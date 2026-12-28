"use client";

import { useEffect, useState } from "react";
import { aiStoryCreationService } from "@/app/services/aiStoryCreationService";
import type { AIStoryInputContextDto } from "@/app/types/aiStory";

/**
 * Giới hạn truyện của bé cho khung bên phải khi Studio mở lại một truyện đang viết: lúc đó luồng nhập ý tưởng
 * không chạy nên không có sẵn. `null` khi chưa biết bé, đang tải hoặc tải lỗi.
 */
export function useChildStoryContext(childProfileId: number | null): AIStoryInputContextDto | null {
  const [loaded, setLoaded] = useState<{ childId: number; context: AIStoryInputContextDto } | null>(null);
  useEffect(() => {
    if (childProfileId === null) return;
    const controller = new AbortController();
    void aiStoryCreationService.getCreationContext(childProfileId, controller.signal).then((r) => {
      if (!controller.signal.aborted && r.success && r.data) setLoaded({ childId: childProfileId, context: r.data });
    });
    return () => controller.abort();
  }, [childProfileId]);
  return loaded?.childId === childProfileId ? loaded.context : null;
}
