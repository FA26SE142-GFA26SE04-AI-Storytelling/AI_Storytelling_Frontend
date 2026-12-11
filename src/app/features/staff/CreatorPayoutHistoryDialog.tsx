"use client";

import "@/app/styles/features/staff/CreatorEarningsDialog.css";
import { useEffect, useState } from "react";
import { CalendarDays, CircleCheck, Hourglass, Undo2, Wallet } from "lucide-react";
import Dialog from "@/app/components/Dialog";
import StatCard from "@/app/components/stats/StatCard";
import { money } from "@/app/components/stats/statFormat";
import { confirmDialog } from "@/app/lib/confirm";
import { showToast } from "@/app/lib/toast";
import { creatorAdminService, formatVnd } from "@/app/services/creatorAdminService";
import type { AdminCreatorStatisticsRow, CreatorPayout, CreatorPayoutOverview } from "@/app/types/creatorAdmin";
import { CreatorPayoutTables } from "./CreatorPayoutTables";
import { loadMonthEarnings } from "./creatorMonthEarnings";
import { fmt } from "./ui";

const orDash = (v: number | undefined) => (v === undefined ? "—" : money(v));

/**
 * Thu nhập của một Creator (5h): số tháng này / đã chốt / chưa chốt (cần quyền xem thống kê), số dư, tài khoản nhận tiền và lịch sử chi
 * (cần quyền chi trả). Admin huỷ được một lần chi (chuyển nhầm, ngân hàng trả lại) kèm lý do: số dư được cộng lại và Creator nhận thông báo.
 * `username` dùng để tìm đúng Creator trong thống kê; AdminCreatorPayouts không truyền `canStats` nên chỉ hiện phần chi trả.
 */
export function CreatorPayoutHistoryDialog({ creatorUserId, username, name, canPayout = true, canStats = false, onClose, onChanged }: {
  creatorUserId: number; username?: string; name: string; canPayout?: boolean; canStats?: boolean; onClose: () => void; onChanged: () => void;
}) {
  const [data, setData] = useState<CreatorPayoutOverview | null>(null);
  const [month, setMonth] = useState<AdminCreatorStatisticsRow | null>(null);
  const [payoutDone, setPayoutDone] = useState(!canPayout);
  const [statsDone, setStatsDone] = useState(!canStats);
  const [reload, setReload] = useState(0);
  const [cancelling, setCancelling] = useState<CreatorPayout | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!canPayout) return;
    let alive = true;
    void creatorAdminService.payoutOverview(creatorUserId).then((r) => {
      if (!alive) return;
      if (r.success) setData(r.data); else showToast(r.message || "Không tải được số dư của nhà sáng tạo.", "err");
      setPayoutDone(true);
    });
    return () => { alive = false; };
  }, [canPayout, creatorUserId, reload]);

  useEffect(() => {
    if (!canStats) return;
    let alive = true;
    const ctrl = new AbortController();
    void loadMonthEarnings({ search: username }, ctrl.signal).then((r) => {
      if (!alive) return;
      setMonth(r.rows?.get(creatorUserId) ?? null);
      if (!r.rows && !r.forbidden) showToast(r.message || "Không tải được thu nhập tháng này.", "err");
      setStatsDone(true);
    });
    return () => { alive = false; ctrl.abort(); };
  }, [canStats, creatorUserId, username]);

  const cancel = async () => {
    const target = cancelling;
    if (!target) return;
    if (!(await confirmDialog(`Huỷ lần chi ${formatVnd(target.amountVnd)}? Số dư của ${name} được cộng lại và nhà sáng tạo nhận thông báo.`))) return;
    setBusy(true);
    const r = await creatorAdminService.cancelPayout(target.payoutId, reason.trim());
    setBusy(false);
    showToast(r.success ? `Đã huỷ lần chi ${formatVnd(target.amountVnd)}; số dư được cộng lại.` : r.message, r.success ? "ok" : "err");
    if (r.success) { setCancelling(null); setReason(""); setReload((n) => n + 1); onChanged(); }
  };

  const acc = data?.payoutAccount;
  const hasStats = !!month || !!data;
  return (
    <Dialog title={`Thu nhập · ${name}`} onClose={onClose} wide>
      {!(payoutDone && statsDone) && <p className="sub">Đang tải…</p>}
      {hasStats && <div className="st-card ced-stats">
        {month && <>
          <StatCard plain icon={CalendarDays} label="Tháng này" value={orDash(month.estimatedEarningsVnd)} tone="gold" />
          <StatCard plain icon={CircleCheck} label="Đã chốt" value={orDash(month.closedEarningsVnd)} />
          <StatCard plain icon={Hourglass} label="Chưa chốt" value={orDash(month.unclosedEstimatedEarningsVnd)} />
        </>}
        {data && <StatCard plain icon={Wallet} label="Số dư" value={orDash(data.balanceVnd)} />}
      </div>}
      {data && <>
        <h4 className="sec-h">Tài khoản nhận tiền</h4>
        {acc ? (
          <div className="kv">
            <div><small>Ngân hàng</small><b>{acc.bankName}</b></div>
            <div><small>Số tài khoản</small><b>{acc.accountNumber}</b></div>
            <div><small>Chủ tài khoản</small><b>{acc.accountHolderName}</b></div>
            {acc.holdUntil != null && <div><small>Tạm giữ chi trả đến</small><b>{fmt(acc.holdUntil)}</b></div>}
          </div>
        ) : <p className="sub">{data.reminder || "Nhà sáng tạo chưa nhập tài khoản nhận tiền."}</p>}
        <CreatorPayoutTables data={data} hideSummary renderPayoutAction={(p) => p.status === "Paid" && (
          <button className="btn btn-g" disabled={busy} onClick={() => { setReason(""); setCancelling(p); }}><Undo2 className="ic" />Huỷ lần chi</button>
        )} />
      </>}
      {cancelling && <>
        <h4 className="sec-h">Huỷ lần chi {formatVnd(cancelling.amountVnd)} (mã {cancelling.bankTransactionCode})</h4>
        <label className="field"><span className="lbl">Lý do (bắt buộc, tối đa 500 ký tự)</span>
          <textarea className="inp" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <div className="row">
          <button className="btn btn-no" disabled={busy || !reason.trim()} onClick={() => void cancel()}>Huỷ lần chi</button>
          <button className="btn btn-g" onClick={() => setCancelling(null)}>Thôi</button>
        </div>
      </>}
    </Dialog>
  );
}
