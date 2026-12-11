import { count, money } from '@/app/components/stats/statFormat';
import type { RevenueCreatorPayouts as Payouts } from '@/app/types/adminStatistics';

export default function RevenueCreatorPayouts({ data }: { data: Payouts }) {
  const cells = [
    { label: 'Thu nhập đã chốt', value: money(data.closedEarningsVnd) },
    { label: 'Quỹ chưa phân phối', value: money(data.retainedFundVnd) },
    { label: 'Đã chi', value: money(data.paidOutVnd), detail: `${count(data.payoutCount)} lần cho ${count(data.creatorsPaid)} nhà sáng tạo` },
    { label: 'Số dư còn nợ', value: money(data.outstandingBalanceVnd), detail: `${count(data.creatorsWithBalance)} nhà sáng tạo` },
  ];
  return (
    <section className="pane admin-stats-section admin-stats-full admin-revenue-detail">
      <h3 className="sec-h">Chi trả nhà sáng tạo</h3>
      <dl className="admin-revenue-metrics admin-revenue-metrics--four">{cells.map(({ label, value, detail }) => (
        <div key={label} className="admin-revenue-metric">
          <dt>{label}</dt><dd>{value}</dd>{detail && <small>{detail}</small>}
        </div>
      ))}</dl>
      <small className="admin-revenue-note">Không áp dụng bộ lọc gói.</small>
    </section>
  );
}
