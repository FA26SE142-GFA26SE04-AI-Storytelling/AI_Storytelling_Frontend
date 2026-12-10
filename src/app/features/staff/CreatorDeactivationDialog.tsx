"use client";

import { useEffect, useState } from "react";
import Dialog from "@/app/components/Dialog";
import { showToast } from "@/app/lib/toast";
import { creatorAdminService } from "@/app/services/creatorAdminService";
import type { AdminAuditLog } from "@/app/types/creatorAdmin";
import { fmt } from "./ui";

/** Lý do nằm trong afterState (chuỗi JSON do Backend ghi); không hiện JSON ra giao diện. */
export const deactivationReason = (log: Pick<AdminAuditLog, "afterState">): string => {
  try {
    const reason = (JSON.parse(log.afterState ?? "") as { reason?: unknown } | null)?.reason;
    return typeof reason === "string" ? reason : "";
  } catch { return ""; }
};

/** Lần vô hiệu hoá gần nhất của một Creator, lấy từ nhật ký thao tác (lọc theo hành động + tài khoản). */
export function CreatorDeactivationDialog({ creator, onClose }: { creator: { id: number; fullName: string }; onClose: () => void }) {
  const [log, setLog] = useState<AdminAuditLog | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    void creatorAdminService.auditLogs({
      action: "ContentCreatorDeactivated", entityType: "UserAccount", entityId: creator.id, pageIndex: 1, pageSize: 1,
    }).then((r) => {
      if (!alive) return;
      if (r.success) setLog(r.data?.items[0] ?? null); else showToast(r.message || "Không tải được lý do vô hiệu hoá.", "err");
      setLoading(false);
    });
    return () => { alive = false; };
  }, [creator.id]);

  return (
    <Dialog title={`Lý do vô hiệu hoá · ${creator.fullName}`} onClose={onClose}>
      {loading && <p className="sub">Đang tải…</p>}
      {!loading && !log && <p className="sub">Không tìm thấy nhật ký vô hiệu hoá của tài khoản này.</p>}
      {log && <div className="kv">
        <div><small>Lý do</small><b>{deactivationReason(log) || "—"}</b></div>
        <div><small>Thời điểm</small><b>{fmt(log.occurredAt)}</b></div>
        <div><small>Người thực hiện</small><b>{log.actorUserId == null ? "Hệ thống" : log.actorFullName || log.actorUsername || `#${log.actorUserId}`}</b></div>
      </div>}
    </Dialog>
  );
}
