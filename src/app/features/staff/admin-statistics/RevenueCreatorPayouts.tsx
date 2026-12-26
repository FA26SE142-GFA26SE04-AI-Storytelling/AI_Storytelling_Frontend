import { count, money } from '@/app/components/stats/statFormat';
import type { RevenueCreatorPayouts as Payouts } from '@/app/types/adminStatistics';

/** "3 tác giả (1 phụ huynh)"; không có phụ huynh thì bỏ phần trong ngoặc. */
function authors(total: number, parents = 0) {
  return `${count(total)} tác giả${parents > 0 ? ` (${count(parents)} phụ huynh)` : ''}`;
}

export default function RevenueCreatorPayouts({ data }: { data: Payouts }) {
  const cells = [
    { label: 'Thu nhập đã chốt', value: money(data.closedEarningsVnd) },
    { label: 'Quỹ chưa phân phối', value: money(data.retainedFundVnd) },
    { label: 'Đã chi', value: money(data.paidOutVnd), detail: `${count(data.payoutCount)} lần cho ${authors(data.creatorsPaid, data.parentsPaid)}` },
    { label: 'Số dư còn nợ', value: money(data.outstandingBalanceVnd), detail: authors(data.creatorsWithBalance, data.parentsWithBalance) },
  ];
  return (
    <section className="pane admin-stats-section admin-stats-full admin-revenue-detail">
      <h3 className="sec-h">Chi trả tác giả</h3>
      <dl className="admin-revenue-metrics admin-revenue-metrics--four">{cells.map(({ label, value, detail }) => (
        <div key={label} className="admin-revenue-metric">
          <dt>{label}</dt><dd>{value}</dd>{detail && <small>{detail}</small>}
        </div>
      ))}</dl>
      <small className="admin-revenue-note">
        Thu nhập đã chốt và quỹ chưa phân phối tính theo ngày chốt kỳ. Không áp dụng bộ lọc gói.
      </small>
    </section>
  );
}
