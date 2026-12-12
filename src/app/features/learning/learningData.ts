"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { parentReadingFeedbackService, parentStorySummaryService } from "@/app/services/childReadingService";
import type { ChildBadge, PagedParentSummaries, PagedReadingFeedback, ParentReadingOverview, ReadingFeedbackFilter, StoryEmotionCode } from "@/app/types/childReading";
import { subscribeNotifications } from "@/app/services/notificationRealtime";
import type { ApiResponse } from "@/app/types/auth";
import { showToast } from "@/app/lib/toast";
import type { RoadmapItem } from "@/app/types/progress";
import { groupStages } from "@/app/services/roadmapAdapters";

export const FEELING_FACE: Record<string, string> = { VeryLike: "😍", Like: "🙂", Neutral: "😐", Dislike: "🙁" };

/** 7 cảm xúc sau khi đọc, theo thứ tự Backend. Nhãn chỉ dùng cho emotionCounts (tổng quan chỉ trả mã); danh sách phiên dùng label từ API. */
export const EMOTION_KEYS: readonly StoryEmotionCode[] = ["Happy", "Funny", "Surprised", "Excited", "Touched", "Sad", "Scared"];
export const EMOTION_FACE: Record<string, string> = { Happy: "😄", Funny: "😂", Surprised: "😮", Excited: "😆", Touched: "🥹", Sad: "😢", Scared: "😨" };
export const EMOTION_LABEL: Record<StoryEmotionCode, string> = { Happy: "Vui", Funny: "Buồn cười", Surprised: "Ngạc nhiên", Excited: "Hồi hộp", Touched: "Cảm động", Sad: "Buồn", Scared: "Hơi sợ" };

/**
 * Tải dữ liệu cho popup (gọi khi mở). Dữ liệu có link ký hết hạn sau 15 phút: khi ảnh/âm thanh lỗi gọi refresh()
 * để lấy link mới, chỉ một lần mỗi lần mở để không lặp vô hạn. Lỗi lần tải đầu: toast rồi đóng popup.
 */
export function usePopupData<T>(load: (signal: AbortSignal) => Promise<ApiResponse<T>>, onClose: () => void) {
  const [data, setData] = useState<T | null>(null);
  const [tick, setTick] = useState(0);
  const refreshed = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).then((r) => {
      if (controller.signal.aborted) return;
      if (r.success && r.data) return setData(r.data);
      showToast(r.success ? "Không tải được dữ liệu, bạn thử lại nhé." : r.message, "err");
      if (tick === 0) onClose();
    });
    return () => controller.abort();
  }, [load, onClose, tick]);
  const refresh = useCallback(() => {
    if (refreshed.current) return;
    refreshed.current = true;
    setTick((t) => t + 1);
  }, []);
  return { data, setData, refresh };
}

export const shortDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";

/** Chia lộ trình thành đã đọc / đang đọc / chờ / đã gỡ hoặc bỏ qua. */
export function splitRoadmap(items: RoadmapItem[] | undefined, counts?: { completed: number; total: number }) {
  const list = items ?? [];
  const done = list.filter((i) => i.status === "completed").sort((a, b) => Date.parse(a.completedAt ?? "") - Date.parse(b.completedAt ?? ""));
  const opens = list.filter((i) => i.status === "open").sort((a, b) => a.id - b.id);
  const open = opens[0] ?? null;
  const queued = list.filter((i) => i.status === "queued").sort((a, b) => a.position - b.position || a.id - b.id);
  const off = list.filter((i) => i.status === "skipped" || i.status === "removed");
  return { done, open, opens, queued, off, stages: groupStages(list), doneCount: counts?.completed ?? done.length, total: counts?.total ?? (done.length + opens.length + queued.length) };
}

type Paged<T> = { data: T | null; error: string; reload: () => void };

/** Chuyển khoảng lọc thời gian sang mốc UTC ISO. */
export function rangeToUtc(range: ReadingFeedbackFilter["range"], now: Date = new Date()): { from: string | null; to: string | null } {
  if (range === "all") return { from: null, to: null };
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (range === "7d") {
    start.setDate(start.getDate() - 6);
  } else if (range === "30d") {
    start.setDate(start.getDate() - 29);
  }
  return { from: start.toISOString(), to: null };
}

/** Truyện bé đã đọc xong: cảm xúc, điểm câu đố, câu trả lời ở điểm dừng (GET /ParentReadingFeedback). */
export function useReadingFeedback(
  childId: number,
  page: number,
  pageSize: number,
  filter: ReadingFeedbackFilter = { status: "Completed", range: "all" },
  enabled = true,
  storyId: number | null = null,
): Paged<PagedReadingFeedback> & { loading: boolean } {
  const [data, setData] = useState<PagedReadingFeedback | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setLoading(true);
    const { from, to } = rangeToUtc(filter.range);
    void parentReadingFeedbackService.list(childId, page, pageSize, { status: filter.status, from, to, storyId }, controller.signal).then((r) => {
      if (controller.signal.aborted) return;
      setLoading(false);
      setData(r.success ? r.data : null);
      setError(r.success ? "" : r.message);
    });
    return () => controller.abort();
  }, [childId, page, pageSize, filter.status, filter.range, enabled, storyId, tick]);
  return { data, error, loading, reload: useCallback(() => setTick((t) => t + 1), []) };
}

/** Tổng quan việc đọc của bé theo khoảng thời gian (GET /ParentReadingFeedback/{id}/overview). */
export function useReadingOverview(childId: number, range: ReadingFeedbackFilter["range"]): Paged<ParentReadingOverview> {
  const [data, setData] = useState<ParentReadingOverview | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { from, to } = rangeToUtc(range);
    void parentReadingFeedbackService.overview(childId, from, to, controller.signal).then((r) => {
      if (controller.signal.aborted) return;
      setData(r.success ? r.data : null);
      setError(r.success ? "" : r.message);
    });
    return () => controller.abort();
  }, [childId, range, tick]);
  return { data, error, reload: useCallback(() => setTick((t) => t + 1), []) };
}

/** Phần bé kể lại cuối truyện (GET /ParentStorySummary). */
/** Huy hiệu đã nhận (mới nhất trước) và chưa nhận (giữ thứ tự hiển thị của Moderator). */
export function badgeShelf(badges: ChildBadge[] | null): { earned: ChildBadge[]; locked: ChildBadge[]; total: number } {
  if (!badges) return { earned: [], locked: [], total: 0 };
  const time = (b: ChildBadge) => (b.earnedAt ? Date.parse(b.earnedAt) : 0);
  return {
    earned: badges.filter((b) => b.earned).sort((a, b) => time(b) - time(a)),
    locked: badges.filter((b) => !b.earned),
    total: badges.length,
  };
}

/** Huy hiệu của bé cho phụ huynh; tải lại khi có thông báo mới (VD: "bé vừa nhận huy hiệu"). */
export function useChildBadges(childId: number, enabled = true): { data: ChildBadge[] | null; error: string; missing: boolean } {
  const [data, setData] = useState<ChildBadge[] | null>(null);
  const [error, setError] = useState("");
  // shortcut: 404 = Backend chưa có API huy hiệu cho phụ huynh (nhánh feat/interactions chưa merge) thì ẩn mục; bỏ khi Backend main có API.
  const [missing, setMissing] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    return subscribeNotifications(() => setTick((t) => t + 1));
  }, [enabled]);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void parentReadingFeedbackService.badges(childId, controller.signal).then((r) => {
      if (controller.signal.aborted) return;
      setData(r.success ? r.data : null);
      setError(r.success ? "" : r.message);
      setMissing(r.status === 404);
    });
    return () => controller.abort();
  }, [childId, enabled, tick]);
  return { data, error, missing };
}

export function useStorySummaries(childId: number, page: number, pageSize: number, enabled = true): Paged<PagedParentSummaries> {
  const [data, setData] = useState<PagedParentSummaries | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void parentStorySummaryService.list(childId, page, pageSize, controller.signal).then((r) => {
      if (controller.signal.aborted) return;
      setData(r.success ? r.data : null);
      setError(r.success ? "" : r.message);
    });
    return () => controller.abort();
  }, [childId, page, pageSize, enabled, tick]);
  return { data, error, reload: useCallback(() => setTick((t) => t + 1), []) };
}
