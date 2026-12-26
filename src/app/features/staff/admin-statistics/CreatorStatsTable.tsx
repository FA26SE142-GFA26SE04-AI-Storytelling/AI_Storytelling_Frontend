import { ArrowDown, ArrowUp, Award } from 'lucide-react';
import { count, money } from '@/app/components/stats/statFormat';
import type { CreatorsStatsQuery } from '@/app/types/adminStatistics';
import type { AdminCreatorStatistics, AdminCreatorStatisticsRow } from '@/app/types/creatorAdmin';
import { CREATOR_TIER_LABEL } from './statLabels';

type SortColumn = CreatorsStatsQuery['sortBy'];
type Sort = { by: SortColumn; dir: CreatorsStatsQuery['sortDir']; onSort: (by: SortColumn) => void };
type TableProps = { rows: AdminCreatorStatisticsRow[]; sort?: Sort }
  | { stats: AdminCreatorStatistics; sort?: never };

function MetricHeader({ label, column, sort }: { label: string; column: SortColumn; sort?: Sort }) {
  if (!sort) return <th>{label}</th>;

  const active = sort.by === column;
  const direction = sort.dir === 'Asc' ? 'ascending' : 'descending';
  const Arrow = sort.dir === 'Asc' ? ArrowUp : ArrowDown;
  return (
    <th aria-sort={active ? direction : undefined}>
      <button className="admin-stats-sort" type="button" onClick={() => sort.onSort(column)}>
        {label}{active && <Arrow aria-hidden="true" />}
      </button>
    </th>
  );
}

const STATUS: Record<string, string> = { Active: 'Đang hoạt động', Suspended: 'Đã vô hiệu hoá', AwaitingApproval: 'Chờ duyệt', Registered: 'Chưa xác thực' };

/** Bảng từng tác giả (nhà sáng tạo và phụ huynh); dùng cho tab thống kê và số liệu đã chụp trong báo cáo đã lưu. */
export function CreatorStatsTable(props: TableProps) {
  const { sort } = props;
  const rows = 'rows' in props ? props.rows : props.stats.creators;
  if (rows.length === 0) {
    return sort
      ? <p className="empty-line">Chưa có dữ liệu trong kỳ này.</p>
      : <p className="sub">Chưa có tác giả nào.</p>;
  }
  return (
    <table className={sort ? 'st-table stack-table admin-stats-sortable' : 'st-table stack-table'}>
      <thead>
        <tr>
          <th>Tác giả</th>
          <th>Cấp</th>
          <MetricHeader label="Truyện tạo trong kỳ" column="StoriesCreated" sort={sort} />
          <th>Đang công khai</th>
          <MetricHeader label="Lượt xem" column="Views" sort={sort} />
          <MetricHeader label="Yêu thích" column="Favorites" sort={sort} />
          <MetricHeader label="Đọc hợp lệ" column="ValidReads" sort={sort} />
          <MetricHeader label="Thu nhập" column="EstimatedEarnings" sort={sort} />
        </tr>
      </thead>
      <tbody>
        {rows.map((c) => (
          <tr key={c.creatorUserId}>
            <td data-label="Tác giả"><b>{c.fullName || c.username}</b>{c.accountRole === 'User' && <> <span className="pill draft">Phụ huynh</span></>}<br /><small className="sub">{c.username} · {STATUS[c.status] ?? c.status}</small></td>
            <td data-label="Cấp">{c.accountRole === 'User' ? '—' : c.tier === 'Partner' ? <span className="pill ok"><Award className="ic" />{CREATOR_TIER_LABEL.Partner}</span> : CREATOR_TIER_LABEL.Standard}</td>
            <td data-label="Truyện tạo trong kỳ">{count(c.storiesCreated)}</td>
            <td data-label="Đang công khai">{count(c.publishedStories)}</td>
            <td data-label="Lượt xem">{count(c.views)}</td>
            <td data-label="Yêu thích">{count(c.favorites)}</td>
            <td data-label="Đọc hợp lệ">{count(c.validReads)}</td>
            <td data-label="Thu nhập">
              <b>{money(c.estimatedEarningsVnd)}</b>
              {c.closedEarningsVnd !== undefined && c.unclosedEstimatedEarningsVnd !== undefined && (
                <><br /><small className="sub">{`Đã chốt ${money(c.closedEarningsVnd)} · Ước tính ${money(c.unclosedEstimatedEarningsVnd)}`}</small></>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
