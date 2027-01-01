import { count } from '@/app/components/stats/statFormat';
import { fmtDate } from '@/app/lib/guardian';
import type { AiErrorRow } from '@/app/types/adminStatistics';
import { AI_ERROR_CATEGORY_LABEL, AI_ERROR_STEP_LABEL, FAILURE_SOURCE_LABEL } from './statLabels';

/** Bảng lỗi AI hay gặp: mỗi dòng là một nhóm lỗi ở một bước, mã gốc để tra log nằm trong phần chi tiết. */
export function AiErrorTable({ rows }: { rows: AiErrorRow[] }) {
  return (
    <table className="st-table stack-table">
      <thead>
        <tr>
          <th>Lỗi</th>
          <th>Bước</th>
          <th>Nguồn</th>
          <th>Số lần</th>
          <th>Người</th>
          <th>Truyện</th>
          <th>Gần nhất</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={`${row.step}-${row.category}-${row.source}`}>
            <td data-label="Lỗi">
              <div className="admin-ai-error-name">
                <b>{AI_ERROR_CATEGORY_LABEL[row.category] ?? row.categoryLabel}</b>
                {row.codes.length > 0 && (
                  <details>
                    <summary>Chi tiết kỹ thuật</summary>
                    <small className="sub">{row.codes.map(({ code, count: times }) => `${code} (${count(times)})`).join(' · ')}</small>
                  </details>
                )}
              </div>
            </td>
            <td data-label="Bước">{AI_ERROR_STEP_LABEL[row.step] ?? row.stepLabel}</td>
            <td data-label="Nguồn">{FAILURE_SOURCE_LABEL[row.source] ?? row.source}</td>
            <td data-label="Số lần"><b>{count(row.count)}</b></td>
            <td data-label="Người">{count(row.users)}</td>
            <td data-label="Truyện">{count(row.stories)}</td>
            <td data-label="Gần nhất">{fmtDate(row.lastAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
