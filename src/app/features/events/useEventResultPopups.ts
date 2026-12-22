"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { loadAllPages, MAX_PAGE_SIZE } from "@/app/lib/loadAllPages";
import { eventService } from "@/app/services/eventService";
import { guardianService } from "@/app/services/guardianService";
import type { AppNotification } from "@/app/types/progress";
import {
  pickEventPopups,
  readDismissedNotificationIds,
  readShownAwardIds,
  rememberDismissedNotification,
  rememberShownAward,
  type EventPopup,
} from "./eventPopups";

/** Pop-up chỉ dựa vào thông báo chưa đọc, nhưng phải xét đủ mọi trang để không sót tin thu hồi giải. */
export async function loadEventPopups(signal: AbortSignal): Promise<EventPopup[]> {
  const [resResults, resNotifs] = await Promise.all([
    eventService.myResults(signal),
    loadAllPages((pageIndex) => guardianService.notificationsPage(pageIndex, { unreadOnly: true, pageSize: MAX_PAGE_SIZE })),
  ]);
  const results = resResults.success && resResults.data ? resResults.data : [];
  const notifs = resNotifs.success && resNotifs.data ? resNotifs.data : [];
  return pickEventPopups(results, notifs, readShownAwardIds(), readDismissedNotificationIds());
}

export function useEventResultPopups() {
  const { user, accessToken } = useAuth();
  const eligible = Boolean(user && accessToken && (user.role === "User" || user.role === "ContentCreator"));
  const [queue, setQueue] = useState<EventPopup[]>([]);
  const current = eligible ? queue[0] ?? null : null;

  useEffect(() => {
    if (!eligible) {
      setQueue([]);
      return;
    }
    const abort = new AbortController();
    let active = true;
    void loadEventPopups(abort.signal).then((popups) => {
      if (active && !abort.signal.aborted) setQueue(popups);
    });
    return () => {
      active = false;
      abort.abort();
    };
  }, [eligible, user?.id]);

  // Chỉ ghi nhận khi người dùng tự đóng / bấm nút trên pop-up: pop-up giải lộ ra
  // trong lúc đang chuyển trang (ParentShell dựng lại) phải được hiện lại ở trang mới.
  const dismissCurrent = useCallback(() => {
    if (!current) return;
    if (current.notificationId) {
      rememberDismissedNotification(current.notificationId);
      void guardianService.markNotificationRead({ id: current.notificationId } as AppNotification);
    }
    if (current.kind === "award" && current.award) rememberShownAward(current.award.awardId);
    setQueue((prev) => prev[0] === current ? prev.slice(1) : prev);
  }, [current]);

  return {
    current,
    remainingCount: Math.max(0, queue.length - 1),
    dismissCurrent,
  };
}
