import { count, money } from '@/app/components/stats/statFormat';
import type { RevenueTransactionHealth as Health } from '@/app/types/adminStatistics';

function rate(value: number | null) {
  return value === null ? '—' : `${value.toLocaleString('vi-VN')}%`;
}

export default function RevenueTransactionHealth({ data }: { data: Health }) {
  const cells = [
    { label: 'Đã thanh toán', value: count(data.paid) },
    { label: 'Chờ thanh toán', value: count(data.pending) },
    { label: 'Hết hạn', value: count(data.expired) },
    { label: 'Sai số tiền', value: count(data.mismatchAmount), detail: money(data.mismatchAmountVnd) },
    { label: 'Admin xác nhận tay', value: count(data.manuallyMarkedPaid), detail: money(data.manuallyMarkedPaidVnd) },
    { label: 'Tỉ lệ thanh toán thành công', value: rate(data.paymentSuccessRate) },
  ];
  return (
    <section className="pane admin-stats-section admin-stats-detail admin-revenue-detail">
      <h3 className="sec-h">Tình trạng giao dịch</h3>
      <dl className="admin-revenue-metrics">{cells.map(({ label, value, detail }) => (
        <div key={label} className="admin-revenue-metric">
          <dt>{label}</dt><dd>{value}</dd>{detail && <small>{detail}</small>}
        </div>
      ))}</dl>
    </section>
  );
}
