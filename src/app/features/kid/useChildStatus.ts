"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { childAccessService } from "@/app/services/childAccessService";
import type { ChildHabit, ReadingTimeStatus } from "@/app/types/readingSchedule";
import { disabledSet } from "./kidFeatures";

/** Backend cộng thời gian màn hình khi hai lần gọi cách nhau tối đa 2 phút, nên app hỏi lại `/me` mỗi phút khi bé đang ở ngoài truyện. */
export const KID_STATUS_POLL_MS = 60_000;

export type ChildStatus = {
  readingTime: ReadingTimeStatus | null;
  habit: ChildHabit | null;
  nickname: string;
  /** Chức năng bố mẹ đã tắt. */
  disabledFeatures: ReadonlySet<string>;
  /** `/me` đã trả lời lần đầu (được hay lỗi). */
  ready: boolean;
  /** Lỗi khi chưa có dữ liệu nào; đã có dữ liệu thì lỗi sau đó không báo. */
  error: string | null;
  /** Hỏi lại ngay (ví dụ khi hết giờ nghỉ, sau khi bé đọc xong một truyện). */
  refresh: () => void;
};

type State = Omit<ChildStatus, "refresh"> & { childId: number; loaded: boolean };
const emptyState = (childId: number): State =>
  ({ childId, loaded: false, readingTime: null, habit: null, nickname: "", disabledFeatures: disabledSet(null), ready: false, error: null });

const sameItems = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && [...a].every((item) => b.has(item));

/**
 * Tên, chức năng bị tắt, giờ đọc và thói quen của bé, lấy từ `/ChildAccessCredential/me` rồi hỏi lại mỗi phút khi trang đang hiện.
 * Lỗi mạng hay phiên hết hạn thì giữ giá trị cũ; việc kết thúc phiên do `useKidSession` lo.
 */
export function useChildStatus(childId: number): ChildStatus {
  const [stored, setState] = useState(() => emptyState(childId));
  // Vừa đổi bé: không dùng dữ liệu của bé trước, kể cả trong lần render này.
  const empty = useMemo(() => emptyState(childId), [childId]);
  const state = stored.childId === childId ? stored : empty;
  const alive = useRef(true);
  const inflight = useRef<AbortController | null>(null);

  const refresh = useCallback(() => {
    const session = childAccessService.readSession();
    if (!session || session.childProfileId !== childId) return;
    inflight.current?.abort();
    const ctrl = new AbortController();
    inflight.current = ctrl;
    void childAccessService.getSessionProfile(session.accessToken).then((r) => {
      if (ctrl.signal.aborted || !alive.current) return;
      setState((last) => {
        const old = last.childId === childId ? last : emptyState(childId);
        if (!r.success || r.data?.childProfileId !== childId) {
          const message = (r.success ? "" : r.message) || "Phiên của bé đã thay đổi.";
          return old.loaded ? old : { ...old, ready: true, error: message };
        }
        const disabled = disabledSet(r.data.disabledFeatures);
        return {
          childId, loaded: true, ready: true, error: null,
          readingTime: r.data.readingTime ?? null,
          habit: r.data.habit ?? null,
          nickname: r.data.nickname,
          disabledFeatures: sameItems(old.disabledFeatures, disabled) ? old.disabledFeatures : disabled,
        };
      });
    });
  }, [childId]);

  useEffect(() => {
    alive.current = true;
    refresh();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") refresh(); }, KID_STATUS_POLL_MS);
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive.current = false;
      inflight.current?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const { readingTime, habit, nickname, disabledFeatures, ready, error } = state;
  return { readingTime, habit, nickname, disabledFeatures, ready, error, refresh };
}

/** Đồng hồ chạy mỗi giây khi `active`; dùng cho các dòng đếm ngược. */
export function useNow(active: boolean, ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(timer);
  }, [active, ms]);
  return now;
}
