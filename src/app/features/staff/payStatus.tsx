import type { PaymentStatus } from "@/app/types/backendContracts";

const PAY_STATUS: Record<PaymentStatus, [string, string]> = {
  Pending: ["wait", "Chờ thanh toán"], Paid: ["ok", "Đã thanh toán"], Expired: ["draft", "Hết hạn"], MismatchAmount: ["flag", "Sai số tiền"],
};
export const PayPill = ({ status }: { status: PaymentStatus }) => { const [tone, label] = PAY_STATUS[status] ?? ["draft", status]; return <span className={`pill ${tone}`}>{label}</span>; };
