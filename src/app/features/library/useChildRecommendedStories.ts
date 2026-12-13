"use client";

import { useEffect, useState } from "react";
import { useRealtimeActivity } from "@/app/hooks/useRealtimeActivity";
import { toCard, type StoryCard } from "@/app/lib/storyView";
import { storyService } from "@/app/services/storyService";

export type ChildRecommendedState = {
  cards: StoryCard[];
  /** false khi bé chưa chọn chủ đề nào trong "Bé thích đọc về". */
  hasInterests: boolean;
  loading: boolean;
  error: string | null;
};

const IDLE: ChildRecommendedState = { cards: [], hasInterests: true, loading: false, error: null };

/**
 * Tải truyện đề xuất cho một bé từ GET /Story/community/recommended (theo "Bé thích đọc về" trong hồ sơ học tập).
 * Đổi bé thì tải lại; có truyện mới được duyệt (community_library) cũng tải lại.
 */
export function useChildRecommendedStories(childId: number | null, enabled: boolean, limit = 6): ChildRecommendedState {
  const [state, setState] = useState<ChildRecommendedState>(IDLE);
  const [revision, setRevision] = useState(0);
  const active = enabled && childId !== null;

  useRealtimeActivity(["community_library"], () => setRevision((n) => n + 1), { enabled: active });

  useEffect(() => {
    if (!active || childId === null) {
      setState(IDLE);
      return;
    }
    const controller = new AbortController();
    setState({ cards: [], hasInterests: true, loading: true, error: null });

    storyService
      .getRecommendedForChild(childId, { pageSize: limit, signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        if (!res.success || !res.data) {
          setState({ cards: [], hasInterests: true, loading: false, error: res.message?.trim() || "Không tải được truyện đề xuất cho bé." });
          return;
        }
        const cards = (res.data.stories?.items ?? []).map((story) => ({
          ...toCard(story),
          creator: true,
          viewCount: story.viewCount,
          favoriteCount: story.favoriteCount,
        }));
        setState({ cards, hasInterests: res.data.hasInterests, loading: false, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof Error && err.name === "AbortError")) return;
        setState({ cards: [], hasInterests: true, loading: false, error: "Không tải được truyện đề xuất cho bé." });
      });

    return () => controller.abort();
  }, [active, childId, limit, revision]);

  return state;
}
