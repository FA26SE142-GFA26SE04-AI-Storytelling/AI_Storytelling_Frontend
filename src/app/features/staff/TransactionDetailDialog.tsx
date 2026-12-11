import Dialog from "@/app/components/Dialog";
import type { AdminPaymentTransactionDto } from "@/app/types/backendContracts";
import { fmt } from "./ui";
import { PayPill } from "./payStatus";

/** Hạn thanh toán chỉ có nghĩa với giao dịch chưa trả. */
export const transactionExpiry = (t: Pick<AdminPaymentTransactionDto, "status" | "expiresAt">) => (t.status === "Paid" ? "—" : fmt(t.expiresAt));

/** Chi tiết một giao dịch: các trường người dùng hiểu được, không hiện mã kỹ thuật nội bộ. */
export default function TransactionDetailDialog({ t, onClose }: { t: AdminPaymentTransactionDto; onClose: () => void }) {
  const rows: [string, React.ReactNode][] = [
    ["Mã giao dịch", <code key="c">{t.transactionCode}</code>],
    ["Người mua", t.payerName ? `${t.payerName} · ${t.payerEmail}` : t.payerEmail],
    ["Gói", t.planName],
    ["Số tiền", `${t.amount.toLocaleString("vi-VN")}đ`],
    ["Trạng thái", <PayPill key="s" status={t.status} />],
    ["Tạo lúc", fmt(t.createdAt)],
    ["Hạn thanh toán", transactionExpiry(t)],
    ["Thanh toán lúc", fmt(t.paidAt)],
    ["Mã SePay", t.sepayTransactionId || "—"],
  ];
  return <Dialog title="Chi tiết giao dịch" onClose={onClose}>
    <div className="kv">
      {rows.map(([label, value]) => <div key={label} style={label === "Người mua" ? { gridColumn: "1 / -1" } : undefined}><small>{label}</small><b>{value}</b></div>)}
    </div>
  </Dialog>;
}
