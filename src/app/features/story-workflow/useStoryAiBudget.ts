'use client';
import { useCallback, useEffect, useState } from 'react';
import { storyAiBudgetService } from '@/app/services/storyAiBudgetService';
import type { ErrorSource, StoryAiBudgetDto } from '@/app/types/aiStory';

type Loaded = { storyId: number; budget: StoryAiBudgetDto | null; failed: boolean };

/** Ngân sách AI của truyện, chỉ tải khi `enabled`. Đóng rồi mở lại (hoặc đổi truyện) thì tải mới, không hiện số liệu cũ. */
export function useStoryAiBudget(storyId: number | null, enabled: boolean) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!enabled || storyId === null) return;
    return () => setLoaded(null);
  }, [storyId, enabled]);

  useEffect(() => {
    if (!enabled || storyId === null) return;
    const controller = new AbortController();
    void storyAiBudgetService.get(storyId, controller.signal).then((r) => {
      if (controller.signal.aborted) return;
      const budget = r.success ? r.data : null;
      setLoaded({ storyId, budget, failed: budget === null });
    });
    return () => controller.abort();
  }, [storyId, enabled, tick]);

  const refresh = useCallback(() => setTick((n) => n + 1), []);
  const current = enabled && loaded?.storyId === storyId ? loaded : null;
  return { budget: current?.budget ?? null, failed: current?.failed ?? false, refresh };
}

const clock = (time: Date) => time.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });

/** Câu báo khi nội dung bị chặn vì phần dàn ý người dùng tự sửa. */
export const outlineEditNote = (budget: StoryAiBudgetDto | null) =>
  `Phần dàn ý bạn đã sửa có nội dung chưa phù hợp với trẻ. Hãy sửa lại dàn ý rồi duyệt lại${budget?.hasBudget ? ', lượt của bạn vẫn được giữ' : ''}.`;

/** Câu báo trước khi bỏ truyện: lượt có được trả không. Null khi chưa biết hoặc truyện không còn giữ lượt. */
export function creditNote(budget: StoryAiBudgetDto | null, failed: boolean): string | null {
  if (failed) return 'Lượt này có thể không được hoàn lại.';
  if (!budget?.hasBudget) return null;
  if (!budget.refundOnAbandon) return 'Lượt này sẽ không được hoàn lại.';
  if (!budget.refundUsableUntil) return 'Bạn sẽ được trả lại 1 lượt.';
  const until = new Date(budget.refundUsableUntil);
  const day = until.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  return `Bạn sẽ được trả lại 1 lượt, dùng được đến ${clock(until)} ngày ${day}.`;
}

/** Câu nói rõ lỗi do ai. Lỗi hệ thống chỉ hứa giữ lượt khi truyện thật sự còn giữ lượt. */
export function failureSourceNote(source: ErrorSource | null | undefined, budget: StoryAiBudgetDto | null): string | null {
  if (!source) return null;
  if (source === 'user') return 'Yêu cầu có nội dung chưa phù hợp với trẻ. Hãy sửa chủ đề, nhân vật hoặc bối cảnh.';
  return budget?.hasBudget ? 'Đây là sự cố của hệ thống. Lượt của bạn vẫn được giữ, thử lại không mất thêm lượt.' : null;
}

/** Câu báo đang tạm khoá thử lại; tự thành null khi tới giờ mở lại, không cần tải lại trang. */
export function useRetryLock(budget: StoryAiBudgetDto | null): string | null {
  const availableAt = budget?.retryAvailableAt;
  const [opened, setOpened] = useState<string | null>(null);
  useEffect(() => {
    if (!availableAt) return;
    const timer = setTimeout(() => setOpened(availableAt), Math.max(0, Date.parse(availableAt) - Date.now()));
    return () => clearTimeout(timer);
  }, [availableAt]);
  if (!availableAt || opened === availableAt) return null;
  // Truyện đã có nội dung (không còn ngân sách) chỉ bị khoá khi người dùng thử lại học liệu quá nhiều lần.
  return `${budget?.hasBudget ? 'Hệ thống đang gặp sự cố' : 'Bạn đã thử lại nhiều lần'}. Bạn có thể thử lại lúc ${clock(new Date(availableAt))}.`;
}
