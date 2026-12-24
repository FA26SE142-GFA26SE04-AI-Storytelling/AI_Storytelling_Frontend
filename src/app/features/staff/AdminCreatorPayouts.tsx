"use client";

import { useCallback, useEffect, useState } from "react";
import { Banknote, CalendarCheck, History } from "lucide-react";
import Dialog from "@/app/components/Dialog";
import { confirmDialog } from "@/app/lib/confirm";
import { creatorAdminService, formatVnd } from "@/app/services/creatorAdminService";
import { subscribeActivity } from "@/app/services/notificationRealtime";
import type { CreatorPayoutDue } from "@/app/types/creatorAdmin";
import { CreatorPayoutHistoryDialog } from "./CreatorPayoutHistoryDialog";
import { fmt, fmtDay, Notice, useAction } from "./ui";

/** Ngày hôm nay theo giờ Việt Nam, dạng yyyy-MM-dd (backend không cho ngày chuyển sau hôm nay). */
const todayVn = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

/**
 * Chi trả cho Creator (5h): hệ thống không chuyển tiền. Admin chuyển khoản đúng bằng số dư bằng ứng dụng ngân hàng, rồi đánh
 * dấu Đã chi kèm mã giao dịch và ngày chuyển. Danh sách gồm Creator đang hoạt động, có số dư đạt mức chi tối thiểu (Admin đặt trong Cài đặt nhà sáng tạo, tab Thu nhập).
 * Creator chưa nhập thông tin nhận tiền vẫn hiện để theo dõi nhưng chưa chi được. Số tiền là số trước thuế.
 */
export function AdminCreatorPayouts() {
  const [rows, setRows] = useState<CreatorPayoutDue[]>([]);
  const [loadError, setLoadError] = useState("");
  const [payment, setPayment] = useState<{ row: CreatorPayoutDue; accountChanged: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [code, setCode] = useState("");
  const [day, setDay] = useState(todayVn());
  const [historyOf, setHistoryOf] = useState<{ id: number; name: string } | null>(null);

  const load = useCallback(async () => {
    const r = await creatorAdminService.payoutsDue();
    const nextRows = r.data ?? [];
    setLoadError(r.success ? "" : r.message);
    setRows(nextRows);
    return r.success ? nextRows : null;
  }, []);
  useEffect(() => { void load(); }, [load]);
  // Kỳ vừa chốt ở tab/thiết bị khác hoặc do worker: tải ngầm lại danh sách chi.
  useEffect(() => subscribeActivity(["creator_payouts"], () => { void load(); }), [load]);
  const { note, setNote, busy, run } = useAction(async () => {
    const nextRows = await load();
    if (!payment || !nextRows) return;
    const previous = payment.row;
    const row = nextRows.find((candidate) => candidate.creatorUserId === previous.creatorUserId);
    setPayment((current) => {
      if (current !== payment) return current;
      if (!row || !row.hasPayoutAccount || row.holdUntil != null) return null;
      const accountChanged = payment.accountChanged || row.bankName !== previous.bankName
        || row.accountNumber !== previous.accountNumber || row.accountHolderName !== previous.accountHolderName;
      return { row, accountChanged };
    });
  });
  const paying = payment?.row;
  const actionBusy = busy || submitting;

  const payable = rows.filter((r) => r.hasPayoutAccount);
  const missing = rows.filter((r) => !r.hasPayoutAccount);
  const sumOf = (list: CreatorPayoutDue[]) => list.reduce((sum, r) => sum + r.balanceVnd, 0);
  const summary = [
    payable.length > 0 ? `${payable.length} nhà sáng tạo có thể chi · tổng ${formatVnd(sumOf(payable))}` : "",
    missing.length > 0 ? `${missing.length} chờ bổ sung thông tin nhận tiền (${formatVnd(sumOf(missing))})` : "",
  ].filter(Boolean).join(" · ");

  return (
    <div className="st-card st-scroll">
      <Notice note={note} />
      {loadError && <div className="notice err" role="status">{loadError}</div>}
      <div className="row">
        <div className="grow">
          <h3>Danh sách chi</h3>
          {summary && <span className="sub">{summary}</span>}
        </div>
        <button className="btn btn-g" disabled={actionBusy} onClick={async () => {
          if (!(await confirmDialog("Chốt thu nhập của nhà sáng tạo đến hết hôm qua và cộng vào số dư ngay, không chờ ngày chốt hằng tháng? Lượt đọc của hôm nay sẽ tính vào lần chốt sau, từ ngày mai."))) return;
          let text = "";
          void run(async () => {
            const r = await creatorAdminService.closePeriodNow();
            if (r.success && r.data) {
              text = `Đã chốt kỳ ${fmtDay(r.data.periodStart)} – ${fmtDay(r.data.periodEnd)}: cộng ${formatVnd(r.data.distributedVnd)} cho ${r.data.creditedCreators} nhà sáng tạo (${r.data.totalValidReads.toLocaleString("vi-VN")} lượt đọc hợp lệ).`;
            }
            return r;
          }).then((ok) => { if (ok && text) setNote({ ok: true, text }); });
        }}><CalendarCheck className="ic" />Chốt kỳ ngay</button>
      </div>
      <p className="sub">Thu nhập của tháng trước được cộng vào số dư từ ngày chốt kỳ đặt trong Cài đặt nhà sáng tạo (mặc định ngày 8 hằng tháng). Chỉ hiện nhà sáng tạo có số dư đạt mức chi tối thiểu đặt trong Cài đặt nhà sáng tạo (nút bánh răng đầu trang); số dư thấp hơn được cộng dồn sang kỳ sau. Nhà sáng tạo chưa nhập thông tin nhận tiền vẫn được liệt kê để theo dõi nhưng chưa chi được; hệ thống nhắc họ bổ sung mỗi lần chốt kỳ.</p>

      {payment && paying && <Dialog title={`Đã chi cho ${paying.fullName}`} onClose={() => setPayment(null)}>
        {payment.accountChanged && <div className="notice" data-inline-notice role="status">Thông tin nhận tiền vừa thay đổi. Kiểm tra tài khoản dưới đây trước khi xác nhận; nếu đã chuyển vào tài khoản cũ, hãy liên hệ nhà sáng tạo.</div>}
        <div className="kv">
          <div><small>Số tiền chuyển (đúng bằng số dư)</small><b>{formatVnd(paying.balanceVnd)}</b></div>
          <div><small>Ngân hàng</small><b>{paying.bankName}</b></div>
          <div><small>Số tài khoản</small><b>{paying.accountNumber}</b></div>
          <div><small>Chủ tài khoản</small><b>{paying.accountHolderName}</b></div>
        </div>
        <label className="field"><span className="lbl">Mã giao dịch ngân hàng</span>
          <input className="inp" maxLength={100} value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
        <label className="field"><span className="lbl">Ngày chuyển</span>
          <input className="inp" type="date" max={todayVn()} value={day} onChange={(e) => setDay(e.target.value)} />
        </label>
        <div className="row"><button className="btn btn-ok" disabled={actionBusy || !code.trim() || !day} onClick={() => {
          setSubmitting(true);
          void run(async () => {
            const result = await creatorAdminService.markPaid(paying.creatorUserId, {
              amountVnd: paying.balanceVnd,
              bankTransactionCode: code.trim(),
              transferredOn: day,
              // Hộp thoại chỉ mở cho dòng có thông tin nhận tiền, nên ba trường này luôn có giá trị.
              expectedBankName: paying.bankName ?? "",
              expectedAccountNumber: paying.accountNumber ?? "",
              expectedAccountHolderName: paying.accountHolderName ?? "",
            });
            if (result.success) setPayment((current) => current === payment ? null : current);
            return result;
          }, `Đã ghi nhận lần chi ${formatVnd(paying.balanceVnd)} cho ${paying.fullName}.`).finally(() => setSubmitting(false));
        }}><Banknote className="ic" />Xác nhận Đã chi</button></div>
      </Dialog>}
      {historyOf && <CreatorPayoutHistoryDialog creatorUserId={historyOf.id} name={historyOf.name}
        onClose={() => setHistoryOf(null)} onChanged={() => void load()} />}

      <table className="st-table stack-table">
        <thead><tr><th>Nhà sáng tạo</th><th>Số dư</th><th>Ngân hàng</th><th>Số tài khoản</th><th>Chủ tài khoản</th><th /></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.creatorUserId}>
              <td data-label="Nhà sáng tạo"><b>{r.fullName}</b>{r.accountRole === "User" && <> <span className="pill draft">Phụ huynh</span></>}<br /><small className="sub">{r.username}</small></td>
              <td data-label="Số dư">
                <b>{formatVnd(r.balanceVnd)}</b>
                {!r.hasPayoutAccount && <><br /><span className="pill wait">Chưa có thông tin nhận tiền</span></>}
                {r.holdUntil != null && <><br /><span className="pill wait">Chờ xác minh đến {fmt(r.holdUntil)}</span></>}
              </td>
              <td data-label="Ngân hàng">{r.bankName ?? "—"}</td>
              <td data-label="Số tài khoản">{r.accountNumber ?? "—"}</td>
              <td data-label="Chủ tài khoản">{r.accountHolderName ?? "—"}</td>
              <td data-label="" style={{ whiteSpace: "nowrap" }}>
                <button className="btn btn-p" disabled={actionBusy || !r.hasPayoutAccount || r.holdUntil != null}
                  title={!r.hasPayoutAccount ? "Nhà sáng tạo chưa nhập thông tin nhận tiền; hệ thống đã nhắc họ bổ sung khi chốt kỳ."
                    : r.holdUntil != null ? `Creator vừa đổi thông tin nhận tiền; tạm giữ chi trả đến ${fmt(r.holdUntil)}` : undefined}
                  onClick={() => { setCode(""); setDay(todayVn()); setPayment({ row: r, accountChanged: false }); }}><Banknote className="ic" />Đã chi</button>
                <button className="btn btn-g" onClick={() => setHistoryOf({ id: r.creatorUserId, name: r.fullName })}><History className="ic" />Lịch sử</button>
              </td>
            </tr>
          ))}
          {rows.length === 0 && !loadError && <tr><td colSpan={6} className="sub">Chưa có nhà sáng tạo nào đến hạn chi.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
