"use client";

import { useCallback, useEffect, useState } from "react";
import { guardianService } from "@/app/services/guardianService";
import type * as B from "@/app/types/backendContracts";

export const REPORT_REASON_LABEL: Record<string, string> = {
  SafetyConcern: "Không an toàn cho trẻ",
  Inappropriate: "Nội dung không phù hợp",
  WrongAgeBand: "Không hợp lứa tuổi",
  Copyright: "Vi phạm bản quyền",
  Cultural: "Không phù hợp văn hoá",
  Other: "Lý do khác",
};

export const REPORT_STATUS: Record<string, [tone: string, label: string]> = {
  Pending: ["wait", "Đang chờ xử lý"],
  Escalated: ["wait", "Đang xem xét thêm"],
  ReviewedDismissed: ["draft", "Không vi phạm"],
  ReviewedArchived: ["ok", "Đã gỡ truyện"],
  ReviewedChangesRequested: ["ok", "Đã yêu cầu sửa"],
  Closed: ["draft", "Đã đóng"],
};

/** Báo cáo còn đang xử lý thì không cho báo cáo lại cùng truyện. */
export const isOpenReport = (r: B.MyContentReportDto) => r.status === "Pending" || r.status === "Escalated";

/** Các báo cáo phụ huynh đã gửi (mới nhất trước). `enabled=false` khi tài khoản không có quyền báo cáo. */
export function useMyReports(enabled = true) {
  const [items, setItems] = useState<B.MyContentReportDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const ctl = new AbortController();
    void guardianService.myReports(ctl.signal).then((r) => {
      if (ctl.signal.aborted) return;
      if (r.success) { setItems(r.data ?? []); setError(null); } else setError(r.message);
    });
    return () => ctl.abort();
  }, [enabled, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { items, error, reload };
}
