import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const signalrMock = vi.hoisted(() => {
  type Handler = (...args: unknown[]) => void;
  const instances: Array<{
    url: string;
    state: string;
    handlers: Map<string, Set<Handler>>;
    reconnectedHandlers: Handler[];
    closeHandlers: Handler[];
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    emit: (method: string, ...args: unknown[]) => void;
    emitReconnected: () => void;
  }> = [];

  class FakeHubConnectionBuilder {
    private url = '';
    withUrl(url: string) {
      this.url = url;
      return this;
    }
    withAutomaticReconnect() {
      return this;
    }
    configureLogging() {
      return this;
    }
    build() {
      const handlers = new Map<string, Set<Handler>>();
      const reconnectedHandlers: Handler[] = [];
      const closeHandlers: Handler[] = [];
      const conn = {
        url: this.url,
        state: 'Disconnected',
        handlers,
        reconnectedHandlers,
        closeHandlers,
        start: vi.fn(async () => {
          conn.state = 'Connected';
        }),
        stop: vi.fn(async () => {
          conn.state = 'Disconnected';
        }),
        on(method: string, cb: Handler) {
          let set = handlers.get(method);
          if (!set) {
            set = new Set();
            handlers.set(method, set);
          }
          set.add(cb);
        },
        off(method: string, cb: Handler) {
          handlers.get(method)?.delete(cb);
        },
        onreconnected(cb: Handler) {
          reconnectedHandlers.push(cb);
        },
        onclose(cb: Handler) {
          closeHandlers.push(cb);
        },
        emit(method: string, ...args: unknown[]) {
          for (const cb of handlers.get(method) ?? []) {
            cb(...args);
          }
        },
        emitReconnected() {
          for (const cb of reconnectedHandlers) {
            cb();
          }
        },
      };
      instances.push(conn);
      return conn;
    }
  }

  return {
    instances,
    token: 'test-jwt-token' as string | null,
    HubConnectionBuilder: FakeHubConnectionBuilder,
    HubConnectionState: { Disconnected: 'Disconnected', Connected: 'Connected' },
    LogLevel: { None: 6 },
    reset() {
      instances.length = 0;
      this.token = 'test-jwt-token';
    },
  };
});

vi.mock('@microsoft/signalr', () => ({
  HubConnectionBuilder: signalrMock.HubConnectionBuilder,
  HubConnectionState: signalrMock.HubConnectionState,
  LogLevel: signalrMock.LogLevel,
}));

vi.mock('@/app/services/authService', () => ({
  authService: {
    getStoredAccessToken: () => signalrMock.token,
  },
}));

import {
  resetRealtimeConnectionForTests,
  subscribeActivity,
  subscribeChildActivity,
  subscribeNotifications,
} from '@/app/services/notificationRealtime';

describe('notificationRealtime', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    signalrMock.reset();
    resetRealtimeConnectionForTests();
  });

  afterEach(() => {
    resetRealtimeConnectionForTests();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('không mở kết nối SignalR khi chưa có token', () => {
    signalrMock.token = null;
    const onNotify = vi.fn();
    const onAct = vi.fn();

    const u1 = subscribeNotifications(onNotify);
    const u2 = subscribeActivity(['moderation_queue'], onAct);

    expect(signalrMock.instances).toHaveLength(0);
    expect(onNotify).not.toHaveBeenCalled();
    expect(onAct).not.toHaveBeenCalled();

    u1();
    u2();
  });

  it('dùng chung 1 HubConnection cho notifications và nhiều topic, chỉ stop khi subscriber cuối rời đi', async () => {
    const onNotify = vi.fn();
    const onQueue = vi.fn();
    const onLibrary = vi.fn();

    const uNotify = subscribeNotifications(onNotify);
    const uQueue = subscribeActivity(['moderation_queue'], onQueue);
    const uLib = subscribeActivity(['community_library'], onLibrary);

    await Promise.resolve();

    expect(signalrMock.instances).toHaveLength(1);
    const conn = signalrMock.instances[0];
    expect(conn.start).toHaveBeenCalledTimes(1);
    expect(conn.stop).not.toHaveBeenCalled();

    uNotify();
    expect(conn.stop).not.toHaveBeenCalled();

    uQueue();
    expect(conn.stop).not.toHaveBeenCalled();

    uLib();
    expect(conn.stop).toHaveBeenCalledTimes(1);
  });

  it('lọc đúng topic, chuẩn hóa PascalCase/camelCase, debounce và gọi callback khi reconnect', async () => {
    const onQueue = vi.fn();
    const onLibrary = vi.fn();

    const unsubQ = subscribeActivity(['moderation_queue'], onQueue, { debounceMs: 250 });
    const unsubL = subscribeActivity(['community_library'], onLibrary, { debounceMs: 250, callOnReconnect: false });

    await Promise.resolve();
    const conn = signalrMock.instances[0];

    conn.emit('ReceiveActivityUpdate', { Topic: 'moderation_queue', Action: 'submitted', EntityId: 101, StoryId: 12, ItemType: 'PublicStoryReview' });
    conn.emit('ReceiveActivityUpdate', { topic: 'moderation_queue', action: 'claimed', entityId: 101, storyId: 12, itemType: 'PublicStoryReview' });
    conn.emit('ReceiveActivityUpdate', { topic: 'events', action: 'published', entityId: 5 });

    expect(onQueue).not.toHaveBeenCalled();
    vi.advanceTimersByTime(250);

    expect(onQueue).toHaveBeenCalledTimes(1);
    expect(onQueue).toHaveBeenCalledWith(expect.objectContaining({
      topic: 'moderation_queue',
      action: 'claimed',
      entityId: 101,
      storyId: 12,
      itemType: 'PublicStoryReview',
    }));
    expect(onLibrary).not.toHaveBeenCalled();

    conn.emit('ReceiveActivityUpdate', { Topic: 'community_library', Action: 'story_published', StoryId: 12 });
    vi.advanceTimersByTime(250);
    expect(onLibrary).toHaveBeenCalledTimes(1);
    expect(onLibrary).toHaveBeenCalledWith(expect.objectContaining({
      topic: 'community_library',
      action: 'story_published',
      storyId: 12,
    }));

    conn.emitReconnected();
    vi.advanceTimersByTime(250);
    expect(onQueue).toHaveBeenCalledTimes(2);
    expect(onQueue).toHaveBeenLastCalledWith(null);
    expect(onLibrary).toHaveBeenCalledTimes(1);

    unsubQ();
    unsubL();
  });
  it('bé nhận tín hiệu riêng trên kết nối độc lập và ngắt kết nối khi hủy đăng ký', () => {
    const onEvent = vi.fn();
    const unsub = subscribeChildActivity('child-jwt', onEvent);

    expect(signalrMock.instances).toHaveLength(1);
    const conn = signalrMock.instances[0];
    conn.emit('ReceiveActivityUpdate', { Topic: 'child_story', Action: 'story_trashed', StoryId: 7 });
    expect(onEvent).toHaveBeenCalledWith(expect.objectContaining({ topic: 'child_story', action: 'story_trashed', storyId: 7 }));

    unsub();
    conn.emit('ReceiveActivityUpdate', { Topic: 'child_story', Action: 'story_trashed', StoryId: 8 });
    expect(onEvent).toHaveBeenCalledTimes(1);
    expect(conn.stop).toHaveBeenCalled();
    expect(subscribeChildActivity('', onEvent)).toBeTypeOf('function');
    expect(signalrMock.instances).toHaveLength(1);
  });
});
