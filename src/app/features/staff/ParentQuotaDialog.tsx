"use client";

import { useCallback, useEffect, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import Dialog from "@/app/components/Dialog";
import { adminPaymentService as pay } from "@/app/services/paymentService";
import type { MyQuotaDto } from "@/app/types/backendContracts";
import { showToast } from "@/app/lib/toast";
import QuotaAdjustDialog from "./QuotaAdjustDialog";
import QuotaSummary from "./QuotaSummary";
import { useAccess } from "./staffAccess";

/** Nút icon "Lượt tạo truyện" ở chi tiết phụ huynh; ẩn khi role không có quyền quản lý lượt. */
export function ParentQuotaButton({ onClick }: { onClick: () => void }) {
  const access = useAccess("quota.manage");
  if (access.state === "Hidden") return null;
  return <button type="button" className="btn btn-s" onClick={onClick}><SlidersHorizontal className="ic" />Lượt tạo truyện</button>;
}

/** Lượt tạo truyện của một phụ huynh (tách theo nguồn) và điều chỉnh lượt nếu có quyền. */
export default function ParentQuotaDialog({ userId, name, onClose, onChanged }: { userId: number; name: string; onClose: () => void; onChanged: () => void }) {
  const access = useAccess("quota.manage");
  const [quota, setQuota] = useState<MyQuotaDto | null>(null);
  const [adjusting, setAdjusting] = useState(false);
  const load = useCallback(async () => {
    const r = await pay.userQuota(userId);
    setQuota(r.success ? r.data : null);
    if (!r.success) showToast(r.message || "Không tải được lượt của phụ huynh.", "err");
  }, [userId]);
  useEffect(() => { void load(); }, [load]);
  return <>
    <Dialog title={`Lượt tạo truyện AI · ${name}`} onClose={onClose}>
      {!quota ? <p className="sub" role="status">Đang tải lượt tạo truyện…</p> : <QuotaSummary q={quota} />}
      {quota && (access.state === "Allowed" || access.state === "Limited") && <div className="row"><span className="grow" />
        <button type="button" className="btn btn-p" onClick={() => setAdjusting(true)}><SlidersHorizontal className="ic" />Điều chỉnh lượt</button></div>}
    </Dialog>
    {adjusting && quota && <QuotaAdjustDialog userId={userId} name={name} quota={quota} onClose={() => setAdjusting(false)} onDone={() => { onChanged(); return load(); }} />}
  </>;
}
