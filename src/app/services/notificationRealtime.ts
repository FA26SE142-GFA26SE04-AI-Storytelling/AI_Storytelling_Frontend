import { HubConnection, HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import { CORE_ORIGIN } from './healthService';
import { authService } from './authService';

export type RealtimeTopic =
  | 'moderation_queue'
  | 'community_library'
  | 'creator_stories'
  | 'roadmaps'
  | 'child_roadmap'
  | 'events'
  | 'admin_todo'
  | 'creator_payouts';

export interface RealtimeActivityEvent {
  topic: RealtimeTopic | string;
  action: string;
  entityId?: number | null;
  storyId?: number | null;
  itemType?: string | null;
  actorUserId?: number | null;
  occurredAt?: string;
}

export interface ActivitySubscriptionOptions {
  debounceMs?: number;
  callOnReconnect?: boolean;
}

interface RawActivityPayload {
  topic?: string;
  Topic?: string;
  action?: string;
  Action?: string;
  entityId?: number | null;
  EntityId?: number | null;
  storyId?: number | null;
  StoryId?: number | null;
  itemType?: string | null;
  ItemType?: string | null;
  actorUserId?: number | null;
  ActorUserId?: number | null;
  occurredAt?: string;
  OccurredAt?: string;
}

interface ActivitySubscriber {
  topics: Set<string>;
  callOnReconnect: boolean;
  trigger: (event: RealtimeActivityEvent | null) => void;
  dispose: () => void;
}

interface SharedConnectionState {
  token: string;
  connection: HubConnection;
  connected: boolean;
  disposed: boolean;
  retry?: ReturnType<typeof setTimeout>;
  refCount: number;
  notificationListeners: Set<() => void>;
  activitySubscribers: Set<ActivitySubscriber>;
  onReceiveNotification: () => void;
  onReceiveActivity: (raw: RawActivityPayload) => void;
  onReconnected: () => void;
  onClose: () => void;
}

let shared: SharedConnectionState | null = null;

function normalizeEvent(raw: RawActivityPayload | null | undefined): RealtimeActivityEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const topic = raw.topic ?? raw.Topic;
  const action = raw.action ?? raw.Action;
  if (!topic || !action) return null;
  return {
    topic,
    action,
    entityId: raw.entityId ?? raw.EntityId ?? null,
    storyId: raw.storyId ?? raw.StoryId ?? null,
    itemType: raw.itemType ?? raw.ItemType ?? null,
    actorUserId: raw.actorUserId ?? raw.ActorUserId ?? null,
    occurredAt: raw.occurredAt ?? raw.OccurredAt,
  };
}

function teardownShared(state: SharedConnectionState) {
  state.disposed = true;
  if (state.retry !== undefined) {
    clearTimeout(state.retry);
    state.retry = undefined;
  }
  state.connection.off('ReceiveNotification', state.onReceiveNotification);
  state.connection.off('ReceiveActivityUpdate', state.onReceiveActivity);
  for (const sub of state.activitySubscribers) {
    sub.dispose();
  }
  state.notificationListeners.clear();
  state.activitySubscribers.clear();
  if (shared === state) {
    shared = null;
  }
  void state.connection.stop().catch(() => {});
}

function ensureSharedConnection(token: string): SharedConnectionState {
  if (shared && shared.token === token && !shared.disposed) {
    return shared;
  }
  if (shared) {
    teardownShared(shared);
  }

  const connection = new HubConnectionBuilder()
    .withUrl(`${CORE_ORIGIN}/hubs/notifications`, {
      accessTokenFactory: () => authService.getStoredAccessToken() ?? '',
      withCredentials: false,
    })
    .withAutomaticReconnect([0, 2000, 10000, 30000])
    .configureLogging(LogLevel.None)
    .build();

  const state: SharedConnectionState = {
    token,
    connection,
    connected: false,
    disposed: false,
    refCount: 0,
    notificationListeners: new Set(),
    activitySubscribers: new Set(),
    onReceiveNotification: () => {
      if (state.disposed) return;
      for (const listener of [...state.notificationListeners]) {
        listener();
      }
    },
    onReceiveActivity: (raw: RawActivityPayload) => {
      if (state.disposed) return;
      const event = normalizeEvent(raw);
      if (!event) return;
      for (const sub of [...state.activitySubscribers]) {
        if (sub.topics.has(event.topic)) {
          sub.trigger(event);
        }
      }
    },
    onReconnected: () => {
      if (state.disposed) return;
      for (const listener of [...state.notificationListeners]) {
        listener();
      }
      for (const sub of [...state.activitySubscribers]) {
        if (sub.callOnReconnect) {
          sub.trigger(null);
        }
      }
    },
    onClose: () => {
      if (state.disposed || state.retry !== undefined) return;
      state.retry = setTimeout(() => {
        state.retry = undefined;
        void start();
      }, 30000);
    },
  };

  const start = async () => {
    if (state.disposed) return;
    try {
      await connection.start();
      if (!state.disposed) {
        state.connected = true;
        for (const listener of [...state.notificationListeners]) {
          listener();
        }
      }
    } catch {
      state.connected = false;
      state.onClose();
    }
  };

  connection.on('ReceiveNotification', state.onReceiveNotification);
  connection.on('ReceiveActivityUpdate', state.onReceiveActivity);
  connection.onreconnected(state.onReconnected);
  connection.onclose(state.onClose);

  shared = state;
  void start();
  return state;
}

function releaseSubscriber(state: SharedConnectionState) {
  state.refCount = Math.max(0, state.refCount - 1);
  if (state.refCount === 0) {
    teardownShared(state);
  }
}

/** Adult-only notification subscription. REST remains authoritative after every event/reconnect. */
export function subscribeNotifications(onUpdate: () => void): () => void {
  const token = authService.getStoredAccessToken();
  if (!token) return () => {};

  const state = ensureSharedConnection(token);
  let active = true;
  const wrapped = () => {
    if (active) onUpdate();
  };

  state.refCount += 1;
  state.notificationListeners.add(wrapped);

  if (state.connected) {
    wrapped();
  }

  return () => {
    if (!active) return;
    active = false;
    state.notificationListeners.delete(wrapped);
    releaseSubscriber(state);
  };
}

/**
 * Đăng ký nhận tín hiệu hoạt động đa vai trò trên cùng kết nối SignalR (/hubs/notifications).
 * Tự động lọc theo topic và gom các sự kiện liên tiếp (debounce) trước khi gọi callback tải lại REST.
 */
export function subscribeActivity(
  topics: readonly (RealtimeTopic | string)[],
  onEvent: (event: RealtimeActivityEvent | null) => void,
  options: ActivitySubscriptionOptions = {},
): () => void {
  const token = authService.getStoredAccessToken();
  if (!token || topics.length === 0) return () => {};

  const state = ensureSharedConnection(token);
  const debounceMs = options.debounceMs ?? 250;
  const callOnReconnect = options.callOnReconnect ?? true;
  let active = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pendingEvent: RealtimeActivityEvent | null = null;

  const sub: ActivitySubscriber = {
    topics: new Set(topics),
    callOnReconnect,
    trigger: (event) => {
      if (!active) return;
      if (debounceMs <= 0) {
        onEvent(event);
        return;
      }
      pendingEvent = event;
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => {
        timer = undefined;
        if (!active) return;
        const latest = pendingEvent;
        pendingEvent = null;
        onEvent(latest);
      }, debounceMs);
    },
    dispose: () => {
      active = false;
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      pendingEvent = null;
    },
  };

  state.refCount += 1;
  state.activitySubscribers.add(sub);

  return () => {
    if (!active) return;
    sub.dispose();
    state.activitySubscribers.delete(sub);
    releaseSubscriber(state);
  };
}

/**
 * Bé đăng ký nhận tín hiệu riêng (nhóm child:{id} trên hub) bằng token của bé, tách khỏi kết nối dùng chung của người lớn.
 * Chỉ là tín hiệu để phản ứng tức thì; REST/polling vẫn là nguồn chính thức nếu kết nối rớt.
 */
export function subscribeChildActivity(
  childToken: string,
  onEvent: (event: RealtimeActivityEvent) => void,
): () => void {
  if (!childToken) return () => {};
  let active = true;
  const connection = new HubConnectionBuilder()
    .withUrl(`${CORE_ORIGIN}/hubs/notifications`, { accessTokenFactory: () => childToken, withCredentials: false })
    .withAutomaticReconnect([0, 2000, 10000, 30000])
    .configureLogging(LogLevel.None)
    .build();
  connection.on('ReceiveActivityUpdate', (raw: RawActivityPayload) => {
    const event = normalizeEvent(raw);
    if (active && event) onEvent(event);
  });
  connection.start().catch(() => {});
  return () => {
    active = false;
    void connection.stop().catch(() => {});
  };
}

/** Chỉ dùng cho unit test: ngắt và xóa kết nối SignalR dùng chung. */
export function resetRealtimeConnectionForTests(): void {
  if (shared) {
    teardownShared(shared);
  }
}
