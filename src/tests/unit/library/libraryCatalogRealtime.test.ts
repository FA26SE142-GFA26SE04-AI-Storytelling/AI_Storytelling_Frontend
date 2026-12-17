import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CommunityLibraryStoryDto } from '@/app/types/backendContracts';

const host = vi.hoisted(() => {
  type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
  const slots: Slot[] = [];
  let cursor = 0;
  let effects: (() => void)[] = [];
  const listeners = new Map<string, Set<(event: { topic: string; action: string } | null) => void>>();

  const sameDeps = (a: readonly unknown[] | undefined, b: readonly unknown[]) =>
    !!a && a.length === b.length && b.every((value, index) => Object.is(value, a[index]));

  return {
    getStories: vi.fn(),
    getCommunityStories: vi.fn(),
    begin() {
      cursor = 0;
      effects = [];
    },
    commit() {
      effects.forEach((effect) => effect());
    },
    emit(topic: string, action: string) {
      for (const [key, set] of listeners) {
        if (key.split(',').includes(topic)) {
          for (const cb of set) {
            cb({ topic, action });
          }
        }
      }
    },
    reset() {
      slots.forEach((slot) => slot.cleanup?.());
      slots.length = 0;
      effects = [];
      listeners.clear();
      this.getStories.mockReset();
      this.getCommunityStories.mockReset();
    },
    useState<T>(initial: T | (() => T)) {
      const index = cursor++;
      slots[index] ??= { value: typeof initial === 'function' ? (initial as () => T)() : initial };
      return [
        slots[index].value as T,
        (next: T | ((current: T) => T)) => {
          slots[index].value = typeof next === 'function'
            ? (next as (current: T) => T)(slots[index].value as T)
            : next;
        },
      ] as const;
    },
    useRef<T>(initial: T) {
      const index = cursor++;
      slots[index] ??= { value: { current: initial } };
      return slots[index].value as { current: T };
    },
    useCallback<T>(callback: T, deps: readonly unknown[]) {
      const index = cursor++;
      if (!sameDeps(slots[index]?.deps, deps)) slots[index] = { value: callback, deps };
      return slots[index].value as T;
    },
    useMemo<T>(factory: () => T, deps: readonly unknown[]) {
      const index = cursor++;
      if (!sameDeps(slots[index]?.deps, deps)) slots[index] = { value: factory(), deps };
      return slots[index].value as T;
    },
    useEffect(effect: () => void | (() => void), deps: readonly unknown[]) {
      const index = cursor++;
      if (!sameDeps(slots[index]?.deps, deps)) {
        effects.push(() => {
          slots[index]?.cleanup?.();
          slots[index] = { deps, cleanup: effect() || undefined };
        });
      }
    },
    subscribe(topics: readonly string[], cb: (event: { topic: string; action: string } | null) => void) {
      const key = topics.join(',');
      let set = listeners.get(key);
      if (!set) {
        set = new Set();
        listeners.set(key, set);
      }
      set.add(cb);
      return () => {
        set?.delete(cb);
      };
    },
  };
});

vi.mock('react', () => ({
  useState: host.useState,
  useRef: host.useRef,
  useCallback: host.useCallback,
  useMemo: host.useMemo,
  useEffect: host.useEffect,
}));

vi.mock('@/app/services/storyService', () => ({
  storyService: {
    getStories: host.getStories,
    getCommunityStories: host.getCommunityStories,
  },
}));

vi.mock('@/app/services/notificationRealtime', () => ({
  subscribeActivity: (topics: readonly string[], cb: (event: { topic: string; action: string } | null) => void) =>
    host.subscribe(topics, cb),
}));

import { clearLibraryCatalogCache, useLibraryCatalog } from '@/app/features/library/useLibraryCatalog';

const communityStory = (id: number, title: string): CommunityLibraryStoryDto => ({
  id,
  title,
  description: 'Mô tả truyện',
  content: null, coverImageUrl: null, moralLesson: null, targetAge: null,
  source: 'Manual', authorUserId: 1, authorName: null, updatedAt: null, publishedAt: null,
  genre: 'fable',
  ageBand: '6-8',
  language: 'vi',
  outputMode: 'reading',
  status: 'Ready',
  isPublished: true,
  createdAt: '2026-11-30T08:00:00Z',
  viewCount: 0,
  favoriteCount: 0,
});

const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
};

afterEach(() => {
  host.reset();
  clearLibraryCatalogCache();
});

describe('useLibraryCatalog realtime', () => {
  it('xóa cache và tải lại danh sách truyện cộng đồng ngay khi nhận sự kiện community_library', async () => {
    host.getStories.mockResolvedValue({ success: true, data: { items: [], hasNextPage: false, totalCount: 0 } });
    host.getCommunityStories
      .mockResolvedValueOnce({
        success: true,
        data: { items: [communityStory(1, 'Truyện cũ')], hasNextPage: false, totalCount: 1 },
      })
      .mockResolvedValueOnce({
        success: true,
        data: { items: [communityStory(2, 'Truyện mới duyệt'), communityStory(1, 'Truyện cũ')], hasNextPage: false, totalCount: 2 },
      });

    const RenderHook = () => {
      host.begin();
      const result = useLibraryCatalog(7, { community: true });
      host.commit();
      return result;
    };

    RenderHook();
    await flush();

    let state = RenderHook();
    expect(state.stories.map((s) => s.id)).toEqual([1]);

    host.emit('community_library', 'story_published');
    await flush();

    state = RenderHook();
    expect(state.stories.map((s) => s.id)).toEqual([2, 1]);
    expect(host.getCommunityStories).toHaveBeenCalledTimes(2);
  });
});
