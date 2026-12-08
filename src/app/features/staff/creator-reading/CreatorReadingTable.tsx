import { count, pct } from '@/app/components/stats/statFormat';
import type { CreatorStoryReadingDto } from '@/app/types/backendContracts';
import { storyReadingAgeLabel, unclassifiedGenre, type ReadingSort, type SortKey } from './readingFilters';

const sortLabels: Record<SortKey, string> = {
  title: 'Truyện',
  views: 'Xem',
  completedReadings: 'Đọc xong',
  completionRate: 'Tỉ lệ',
  validReads: 'Hợp lệ',
  favorites: 'Yêu thích',
};

export function CreatorReadingTable({
  stories,
  sort,
  onSort,
  onSelect,
}: {
  stories: readonly CreatorStoryReadingDto[];
  sort: ReadingSort;
  onSort: (key: SortKey) => void;
  onSelect: (story: CreatorStoryReadingDto) => void;
}) {
  if (stories.length === 0) {
    return <p className="empty-line">Không có truyện nào khớp bộ lọc.</p>;
  }

  const arrow = sort.direction === 'asc' ? '▲' : '▼';
  function sortHeader(key: SortKey) {
    const active = sort.key === key;
    return (
      <th scope="col" aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined}>
        <button type="button" className="creator-reading-sort-header" onClick={() => onSort(key)}>
          {sortLabels[key]} {active && <span aria-hidden="true">{arrow}</span>}
        </button>
      </th>
    );
  }

  return (
    <>
      <div className="creator-reading-mobile-sort">
        <label className="field">
          Sắp xếp theo
          <select className="inp" value={sort.key} onChange={(event) => onSort(event.target.value as SortKey)}>
            {Object.entries(sortLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <button type="button" className="btn btn-g" onClick={() => onSort(sort.key)}>
          {sort.direction === 'asc' ? 'Tăng dần' : 'Giảm dần'} <span aria-hidden="true">{arrow}</span>
        </button>
      </div>
      <div className="st-card st-scroll">
        <table className="st-table stack-table">
          <thead>
            <tr>
              {sortHeader('title')}
              <th scope="col">Độ tuổi</th>
              <th scope="col">Thể loại</th>
              {sortHeader('views')}
              {sortHeader('completedReadings')}
              {sortHeader('completionRate')}
              {sortHeader('validReads')}
              {sortHeader('favorites')}
              <th scope="col">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {stories.map((story) => {
              const barWidth = `${Math.max(0, Math.min(100, Math.round(story.completionRate * 100)))}%`;
              return (
                <tr key={story.storyId}>
                  <td data-label="Truyện">{story.title}</td>
                  <td data-label="Độ tuổi">{storyReadingAgeLabel(story)}</td>
                  <td data-label="Thể loại">{story.genre ?? unclassifiedGenre}</td>
                  <td data-label="Xem">{count(story.views)}</td>
                  <td data-label="Đọc xong">{count(story.completedReadings)}</td>
                  <td data-label="Tỉ lệ">
                    <span className="creator-reading-rate">
                      <span className="creator-reading-rate-track" aria-hidden="true">
                        <span style={{ width: barWidth }} />
                      </span>
                      <span>{pct(story.completionRate)}</span>
                    </span>
                  </td>
                  <td data-label="Hợp lệ">{count(story.validReads)}</td>
                  <td data-label="Yêu thích">{count(story.favorites)}</td>
                  <td data-label="">
                    <button
                      type="button"
                      className="btn btn-g"
                      aria-label={`Xem riêng ${story.title}`}
                      onClick={() => onSelect(story)}
                    >
                      Xem riêng
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
