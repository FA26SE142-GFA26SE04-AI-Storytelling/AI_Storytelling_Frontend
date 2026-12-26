import { count, money } from '@/app/components/stats/statFormat';
import type { RevenuePlanDetail } from '@/app/types/adminStatistics';
import { PLAN_TYPE_LABEL } from './statLabels';

const columns = ['Gói', 'Loại gói', 'Giao dịch', 'Doanh thu', 'Quỹ trích', 'Lợi nhuận', 'Tỉ suất'];

export default function RevenuePlanTable({ rows }: { rows: RevenuePlanDetail[] }) {
  return (
    <section className="pane admin-stats-section admin-stats-full admin-revenue-plans">
      <h3 className="sec-h">Chi tiết theo gói</h3>
      {rows.length === 0 ? (
        <p>Không có giao dịch trong kỳ.</p>
      ) : (
        <div className="admin-revenue-table-scroll">
          <table className="admin-revenue-table">
            <caption>Chi tiết doanh thu, quỹ trích và lợi nhuận của từng gói</caption>
            <thead><tr>{columns.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{rows.map((row) => (
              <tr key={row.planId}>
                <th scope="row">{row.planName}</th>
                <td>{PLAN_TYPE_LABEL[row.planType] ?? row.planType}</td>
                <td>{count(row.paidTransactions)}</td>
                <td>{money(row.revenueVnd)}</td>
                <td>{money(row.creatorFundVnd)}</td>
                <td className={row.profitVnd < 0 ? 'admin-stats-negative' : undefined}>{money(row.profitVnd)}</td>
                <td>{row.marginPercent === null ? '—' : `${row.marginPercent.toLocaleString('vi-VN')}%`}</td>
              </tr>
            ))}</tbody>
          </table>
          <small className="admin-revenue-note">
            Quỹ trích của từng gói là số ước tính, không gồm quỹ chưa phân phối. Tổng có thể khác thẻ Quỹ tác giả và Lợi nhuận.
          </small>
        </div>
      )}
    </section>
  );
}
