import type { JSX } from 'react';
import { count, pct } from '@/app/components/stats/statFormat';
import type { StatBreakdownRow } from '@/app/types/adminStatistics';

export default function StatsBreakdown({ title, rows, labels }: {
  title: string;
  rows: StatBreakdownRow[];
  labels?: Record<string, string>;
}): JSX.Element {
  return (
    <section className="pane admin-stats-section">
      <h3 className="sec-h">{title}</h3>
      {rows.length === 0 ? <p className="empty-line">Chưa có dữ liệu trong kỳ này.</p> : (
        <div className="st-scroll">
          <table className="stack-table st-table">
            <thead>
              <tr><th>Phân nhóm</th><th>Số lượng</th><th>Tỷ trọng</th></tr>
            </thead>
            <tbody>
              {rows.map(({ key, label, value, share }) => (
                <tr key={key}>
                  <td data-label="Phân nhóm">{labels ? (Object.hasOwn(labels, key) ? labels[key] : key) : label}</td>
                  <td data-label="Số lượng">{count(value)}</td>
                  <td data-label="Tỷ trọng">{share === null ? '—' : pct(share)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
