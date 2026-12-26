"use client";

import { useEffect, useState } from "react";
import { Check, CirclePause, CirclePlay, X } from "lucide-react";
import Dialog from "@/app/components/Dialog";
import { confirmDialog } from "@/app/lib/confirm";
import { showToast } from "@/app/lib/toast";
import { parentIncomeAdminService as svc } from "@/app/services/parentIncomeService";
import type { AdminParentIncomeApplication } from "@/app/types/parentIncome";
import { ADMIN_TODO_CHANGED } from "./adminTodo";
import { Pill, ReasonField, fmt } from "./ui";

export const INCOME_PILL: Record<AdminParentIncomeApplication["incomeStatus"], [string, string]> = {
  None: ["draft", "Chưa tính tiền"], Transition: ["wait", "Chuyển tiếp"], Active: ["ok", "Đang tính tiền"], Suspended: ["flag", "Tạm dừng"],
};

/** Xem đơn nhận thu nhập kèm truyện đang đăng; duyệt, từ chối, tạm dừng hoặc mở lại. Không duyệt nội dung truyện ở đây. */
export function ParentIncomeApplicationDialog({ id, onClose, onDone }: { id: number; onClose: () => void; onDone: () => void }) {
  const [app, setApp] = useState<AdminParentIncomeApplication | null>(null);
  const [error, setError] = useState("");
  const [asking, setAsking] = useState<"reject" | "suspend" | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void svc.application(id).then((r) => {
      if (!alive) return;
      if (r.success && r.data) setApp(r.data);
      else setError(r.message || "Không tải được đơn nhận thu nhập.");
    });
    return () => { alive = false; };
  }, [id]);

  if (!app) return <Dialog title="Đơn nhận thu nhập của phụ huynh" onClose={onClose} className="st-dlg" wide>
    {error ? <p className="notice err" role="alert" data-inline-notice>{error}</p> : <p className="sub">Đang tải…</p>}
  </Dialog>;

  const finish = async (call: () => ReturnType<typeof svc.approve>, okText: string) => {
    setBusy(true);
    const r = await call();
    setBusy(false);
    showToast(r.message || (r.success ? okText : "Không xử lý được đơn."), r.success ? "ok" : "err");
    // 409: người khác vừa xử lý hoặc trạng thái đã đổi, nên đơn đang mở đã cũ.
    if (!r.success && r.status !== 409) return;
    window.dispatchEvent(new Event(ADMIN_TODO_CHANGED));
    onDone();
  };
  const approve = async () => {
    if (!(await confirmDialog(`Duyệt đơn của ${app.applicantFullName}? Lượt đọc từ lúc này được tính tiền từ quỹ tác giả.`))) return;
    await finish(() => svc.approve(app.id), "Đã duyệt đơn nhận thu nhập.");
  };
  const ask = (kind: "reject" | "suspend" | null) => { setAsking(kind); setReason(""); };
  const confirmReason = () => {
    const note = reason.trim();
    if (!note) return;
    void (asking === "reject"
      ? finish(() => svc.reject(app.id, note), "Đã từ chối đơn nhận thu nhập.")
      : finish(() => svc.suspend(app.applicantUserId, note), "Đã tạm dừng thu nhập."));
  };
  const [incomeTone, incomeLabel] = INCOME_PILL[app.incomeStatus];
  const approved = app.status === "Approved";

  return (
    <Dialog title="Đơn nhận thu nhập của phụ huynh" onClose={onClose} className="st-dlg" wide>
      <div className="kv">
        <div><small>Họ tên</small><b>{app.applicantFullName}</b></div>
        <div><small>Tên đăng nhập</small><b>{app.applicantUsername}</b></div>
        <div><small>Email</small><b>{app.applicantEmail}</b></div>
        <div><small>Tài khoản</small><Pill status={app.applicantStatus} /></div>
        <div><small>Bút danh</small><b>{app.penName || "—"}</b></div>
        <div><small>Nộp lúc</small><b>{fmt(app.createdAt)}</b></div>
        <div><small>Đơn</small><Pill status={app.status} /></div>
        <div><small>Thu nhập</small><span className={`pill ${incomeTone}`}>{incomeLabel}</span></div>
        {app.incomeSince && <div><small>Tính tiền từ</small><b>{fmt(app.incomeSince)}</b></div>}
        {app.status !== "Pending" && <div><small>Người xử lý</small><b>{app.reviewedByName ?? "—"}</b></div>}
        {app.status !== "Pending" && <div><small>Xử lý lúc</small><b>{fmt(app.reviewedAt)}</b></div>}
      </div>
      <div className="field"><span className="lbl">Giới thiệu bản thân</span><div className="st-content">{app.introduction || "—"}</div></div>
      <div className="field">
        <span className="lbl">Truyện đang ở thư viện ({app.publishedStories?.length ?? 0})</span>
        <ul className="st-content">{app.publishedStories?.map((s) => <li key={s.storyId}>{s.title || "Truyện chưa đặt tên"}</li>)}</ul>
      </div>
      <p>Truyện từng bị gỡ vì vi phạm: {app.removedForViolationCount ?? 0}</p>
      {app.rejectionReason && <div className="field"><span className="lbl">Lý do từ chối</span><div className="st-content">{app.rejectionReason}</div></div>}
      {approved && app.suspendedReason && <div className="field"><span className="lbl">Lý do tạm dừng</span><div className="st-content">{app.suspendedReason}</div></div>}

      {asking ? <>
        <ReasonField label={asking === "reject" ? "Lý do từ chối" : "Lý do tạm dừng"} value={reason} onChange={setReason} />
        {asking === "suspend" && <p className="sub">Truyện vẫn ở thư viện và số dư đã có vẫn được chi trả. Phụ huynh thấy lý do này.</p>}
        <div className="row">
          <button type="button" className="btn btn-s" disabled={busy} onClick={() => ask(null)}>Huỷ</button>
          <button type="button" className="btn btn-no" disabled={busy || !reason.trim()} onClick={confirmReason}>{asking === "reject" ? "Gửi từ chối" : "Xác nhận tạm dừng"}</button>
        </div>
      </> : <div className="row">
        {app.status === "Pending" && <>
          <button type="button" className="btn btn-ok" disabled={busy} onClick={() => void approve()}><Check className="ic" />Duyệt</button>
          <button type="button" className="btn btn-no" disabled={busy} onClick={() => ask("reject")}><X className="ic" />Từ chối</button>
        </>}
        {approved && app.incomeStatus === "Active" && <button type="button" className="btn btn-no" disabled={busy} onClick={() => ask("suspend")}><CirclePause className="ic" />Tạm dừng thu nhập</button>}
        {approved && app.incomeStatus === "Suspended" && <button type="button" className="btn btn-ok" disabled={busy} onClick={() => void finish(() => svc.resume(app.applicantUserId), "Đã mở lại thu nhập.")}><CirclePlay className="ic" />Mở lại thu nhập</button>}
      </div>}
    </Dialog>
  );
}
