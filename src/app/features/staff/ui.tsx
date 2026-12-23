"use client";

import { useState } from "react";

export type Note = { ok: boolean; text: string } | null;

/** Khung một trang trong khu vận hành: tiêu đề, nút phụ, nội dung cuộn. */
/** Không có thanh tiêu đề; nút hành động (`actions`) nằm đầu khung nội dung. `fit`: giữ nội dung vừa khung nhìn (các cột tự cuộn bên trong). */
export function Page({ title, actions, fit, children }: { title: string; sub?: string; actions?: React.ReactNode; fit?: boolean; children: React.ReactNode }) {
  return (
    <section className="ws dock" style={{ gridTemplateColumns: "1fr" }}>
      <div className="pane st-page">
        <div className={`st-body${fit ? " fit" : ""}`} role="region" aria-label={title}>
          {actions && <div className="row">{actions}</div>}
          {children}
        </div>
      </div>
    </section>
  );
}

export function Notice({ note }: { note: Note }) {
  return note ? <div className={`notice ${note.ok ? "ok" : "err"}`} role="status">{note.text}</div> : null;
}

/** Chạy một thao tác trả ApiResponse, hiện thông báo kết quả rồi tải lại. */
export function useAction(reload: () => unknown) {
  const [note, setNote] = useState<Note>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<{ success: boolean; message: string }>, okText?: string) => {
    setBusy(true);
    setNote(null);
    const r = await fn();
    setBusy(false);
    setNote({ ok: r.success, text: r.success ? (okText ?? (r.message || "Đã lưu.")) : r.message || "Không thực hiện được." });
    await reload();
    return r.success;
  };
  return { note, setNote, busy, run };
}

/** Câu báo khi tải trang lỗi. Mất mạng thì không dùng câu của lệnh lưu ("Nội dung đang sửa vẫn còn…"). */
export const loadErrorText = (r: { status?: number; message: string }, fallback: string) =>
  r.status === 0 ? "Không kết nối được máy chủ. Hãy kiểm tra mạng rồi bấm Thử lại." : r.message || fallback;

export const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
export const fmtDay = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("vi-VN") : "—");

export const STAFF_STATUS: Record<string, [string, string]> = {
  invited: ["wait", "Đã mời"], active: ["ok", "Đang hoạt động"], deactivated: ["draft", "Đã vô hiệu hoá"],
  pending_approval: ["wait", "Chờ duyệt"], rejected: ["flag", "Bị từ chối"], pending: ["wait", "Chờ duyệt"], approved: ["ok", "Đã duyệt"],
  locked: ["wait", "Khoá đăng nhập"], suspended: ["flag", "Tạm khoá"], unverified: ["draft", "Chưa xác thực"],
  // AccountStatus và CreatorApplicationStatus của backend (tài khoản và đơn đăng ký Content Creator).
  Registered: ["draft", "Chưa xác thực email"], AwaitingApproval: ["wait", "Chờ duyệt"], AwaitingResubmit: ["flag", "Bị từ chối, chờ nộp lại"], Active: ["ok", "Đang hoạt động"], Suspended: ["flag", "Đã vô hiệu hoá"],
  Pending: ["wait", "Chờ duyệt"], Approved: ["ok", "Đã duyệt"], Rejected: ["flag", "Bị từ chối"],
};
export function Pill({ status }: { status: string }) {
  const [tone, label] = STAFF_STATUS[status] ?? ["draft", status];
  return <span className={`pill ${tone}`}>{label}</span>;
}

/** Ô lý do bắt buộc trong popup (từ chối, vô hiệu hoá), kèm bộ đếm ký tự. */
export function ReasonField({ label, value, onChange, max = 500 }: { label: string; value: string; onChange: (v: string) => void; max?: number }) {
  return (
    <label className="field">
      <span className="lbl">{label} ({value.length}/{max})</span>
      <textarea className="inp" rows={4} maxLength={max} autoFocus value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
