"use client";

import { useState } from "react";
import { Coins } from "lucide-react";
import Dialog from "@/app/components/Dialog";
import { confirmDialog } from "@/app/lib/confirm";
import { adminPaymentService as pay } from "@/app/services/paymentService";
import type { MyQuotaDto } from "@/app/types/backendContracts";
import { otherCredits } from "./QuotaSummary";
import { Notice, useAction } from "./ui";

/** Các nguồn đang còn lượt, ví dụ "Gói tháng 3 · Dùng thử 1". */
const creditSources = (q: MyQuotaDto) => ([["Gói tháng", q.cycleCredits], ["Gói bổ sung", q.addOnCredits], ["Dùng thử", q.trialCredits], ["Lượt khác", otherCredits(q)]] as const)
  .filter(([, count]) => count > 0).map(([label, count]) => `${label} ${count}`).join(" · ");

/** Popup cấp / trừ lượt tạo truyện AI kèm lý do cho một tài khoản phụ huynh (trang Lượt tạo truyện và chi tiết phụ huynh). */
export default function QuotaAdjustDialog({ userId, name, quota, onClose, onDone }: { userId: number; name: string; quota: MyQuotaDto; onClose: () => void; onDone: () => unknown }) {
  const [form, setForm] = useState({ amount: 1, reason: "" });
  const { note, setNote, busy, run } = useAction(onDone);
  // Đổi bất kỳ trường nào thì bỏ thông báo lỗi cũ, tránh hiện lỗi cạnh dữ liệu mới.
  const edit = (next: typeof form) => { setNote(null); setForm(next); };
  const deducting = form.amount < 0;
  const after = quota.totalRemaining + form.amount;
  const sources = creditSources(quota);
  const valid = form.amount !== 0 && after >= 0 && Number.isInteger(form.amount) && form.reason.trim().length > 0 && form.reason.length <= 500;
  return <Dialog title={`Điều chỉnh lượt tạo truyện AI · ${name}`} onClose={onClose}>
    <div className="st-form">
      <div className="quota-now">
        <div><b>Còn lại: {quota.totalRemaining} lượt</b>{form.amount !== 0 && after >= 0 && <b> → {deducting ? "Sau khi trừ" : "Sau khi cấp"}: {after} lượt</b>}</div>
        {after < 0 && <div className="over" role="alert">Chỉ còn {quota.totalRemaining} lượt để trừ.</div>}
        {sources && <div>Nguồn lượt: {sources}</div>}
        <small>{deducting ? "Lượt sắp hết hạn bị trừ trước, lượt không hết hạn trừ sau cùng." : "Lượt cấp thêm không hết hạn."} Không ảnh hưởng lượt đọc thư viện.</small>
      </div>
      <div className="seg" role="radiogroup" aria-label="Cấp hay trừ lượt" style={{ maxWidth: 260 }}>
        <button type="button" role="radio" aria-checked={form.amount > 0} className={form.amount > 0 ? "on" : ""} onClick={() => edit({ ...form, amount: Math.abs(form.amount) || 1 })}>Cấp thêm</button>
        <button type="button" role="radio" aria-checked={form.amount < 0} className={form.amount < 0 ? "on" : ""} onClick={() => edit({ ...form, amount: -Math.abs(form.amount || 1) })}>Trừ bớt</button>
      </div>
      <label className="field"><span className="lbl">Số lượt</span><input className="inp" type="number" min={1} value={Math.abs(form.amount)} onChange={(e) => { const n = Math.max(0, Math.floor(+e.target.value || 0)); edit({ ...form, amount: form.amount < 0 ? -n : n }); }} /></label>
      <label className="field"><span className="lbl">Lý do</span><textarea className="inp" rows={3} maxLength={500} value={form.reason} onChange={(e) => edit({ ...form, reason: e.target.value })} placeholder="Ví dụ: bù lượt do lỗi tạo truyện" /></label>
      <Notice note={note} />
      <div className="row"><button className="btn btn-g" onClick={onClose}>Huỷ</button><span className="grow" />
        <button className="btn btn-p" disabled={busy || !valid} onClick={async () => {
          if (form.amount < 0 && !(await confirmDialog(`Trừ ${-form.amount} lượt tạo truyện AI của ${name}? Sau khi trừ còn ${after} lượt.`))) return;
          const ok = await run(() => pay.adjust({ userId, amount: form.amount, reason: form.reason.trim() }), form.amount > 0 ? `Đã cấp ${form.amount} lượt tạo truyện AI.` : `Đã trừ ${-form.amount} lượt tạo truyện AI.`);
          if (ok) onClose();
        }}><Coins className="ic" />Lưu</button></div>
    </div>
  </Dialog>;
}
