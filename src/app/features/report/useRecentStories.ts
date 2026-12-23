"use client";

import { useEffect, useState } from "react";
import { storyService } from "@/app/services/storyService";
import { toCard, type StoryCard } from "@/app/lib/storyView";

/** 12 truyện AI mới nhất của tôi cho bảng "Nhật ký truyện gần đây". */
export function useRecentStories(): { items: StoryCard[]; loading: boolean; error: string | null } {
  const [state, setState] = useState<{ items: StoryCard[]; loading: boolean; error: string | null }>({ items: [], loading: true, error: null });

  useEffect(() => {
    let closed = false;
    void storyService.getStories({ pageIndex: 1, pageSize: 12, isDescending: true }).then((res) => {
      if (!closed) setState({ items: (res.data?.items ?? []).map(toCard), loading: false, error: res.success ? null : res.message });
    });
    return () => { closed = true; };
  }, []);

  return state;
}
