"use client";

import { useEffect, useRef } from "react";
import {
  subscribeActivity,
  type ActivitySubscriptionOptions,
  type RealtimeActivityEvent,
  type RealtimeTopic,
} from "@/app/services/notificationRealtime";

export interface UseRealtimeActivityOptions extends ActivitySubscriptionOptions {
  enabled?: boolean;
}

/**
 * Lắng nghe tín hiệu hoạt động realtime theo danh sách topic và chạy callback mới nhất.
 * Không gọi useAuth() để an toàn với các unit test không bọc AuthProvider.
 */
export function useRealtimeActivity(
  topics: readonly (RealtimeTopic | string)[],
  onUpdate: (event: RealtimeActivityEvent | null) => void,
  options: UseRealtimeActivityOptions = {},
): void {
  const { enabled = true, debounceMs = 250, callOnReconnect = true } = options;
  const onUpdateRef = useRef(onUpdate);

  useEffect(() => {
    onUpdateRef.current = onUpdate;
  });

  const topicKey = topics.join(",");

  useEffect(() => {
    if (!enabled || !topicKey) return;
    return subscribeActivity(
      topicKey.split(","),
      (event) => onUpdateRef.current(event),
      { debounceMs, callOnReconnect },
    );
  }, [enabled, topicKey, debounceMs, callOnReconnect]);
}
