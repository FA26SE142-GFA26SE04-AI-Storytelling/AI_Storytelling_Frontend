import { useState } from 'react';
import { count, money } from '@/app/components/stats/statFormat';
import type { RevenueTransactions } from '@/app/types/adminStatistics';

const COLLAPSED_ROWS = 6;

/** Ngày UTC như các mốc của biểu đồ, để dòng trong bảng khớp với bậc trên đường. */
const paidDay = (paidAt: string) => `${paidAt.slice(8, 10)}/${paidAt.slice(5, 7)}/${paidAt.slice(0, 4)}`;

export default function RevenueTransactionList({ data }: { data: RevenueTransactions }) {
  const [expanded, setExpanded] = useState(false);
  const { items, payersVisible, totalCount } = data;
  const rows = expanded ? items : items.slice(0, COLLAPSED_ROWS);
  return (
    <div className="admin-revenue-transactions">
      <h4 className="sec-h">Giao dịch trong kỳ</h4>
      {items.length === 0 ? <p>Không có giao dịch trong kỳ.</p> : (
        <div className="admin-revenue-table-scroll">
          <table className="admin-revenue-table">
            <thead><tr>
              <th scope="col">Ngày</th>
              {payersVisible && <th scope="col">Người mua</th>}
              <th scope="col">Gói</th>
              <th scope="col">Số tiền</th>
            </tr></thead>
            <tbody>{rows.map(({ id, paidAt, payerName, planName, amountVnd }) => (
              <tr key={id}>
                <td>{paidDay(paidAt)}</td>
                {payersVisible && <td>{payerName || '—'}</td>}
                <td>{planName}</td>
                <td>{money(amountVnd)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {expanded && totalCount > items.length && (
        <small className="admin-revenue-note">Hiện {count(items.length)} giao dịch mới nhất trên tổng {count(totalCount)}. Xem đủ ở trang Thanh toán.</small>
      )}
      {items.length > COLLAPSED_ROWS && (
        <button type="button" className="btn btn-s" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Thu gọn' : `Xem thêm ${count(items.length - COLLAPSED_ROWS)} giao dịch`}
        </button>
      )}
    </div>
  );
}
