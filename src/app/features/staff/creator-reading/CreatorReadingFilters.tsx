import type { CreatorStoryReadingDto } from '@/app/types/backendContracts';
import { ageBandOptionLabel, unclassifiedGenre, type ReadingFilters } from './readingFilters';

export function CreatorReadingFilters({
  stories,
  filters,
  onChange,
}: {
  stories: readonly CreatorStoryReadingDto[];
  filters: ReadingFilters;
  onChange: (filters: ReadingFilters) => void;
}) {
  // Keep active choices available when a different period has no matching rows.
  const ages = [...new Set([...stories.map((story) => story.ageBand), filters.ageBand])]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
  const genres = [...new Set([...stories.map((story) => story.genre), filters.genre])]
    .filter((genre) => genre !== undefined)
    .sort((a, b) => (a ?? unclassifiedGenre).localeCompare(b ?? unclassifiedGenre, 'vi'));

  return (
    <div className="st-form creator-reading-filters">
      <label className="field">
        Tìm truyện
        <input
          className="inp"
          type="search"
          placeholder="Tìm truyện…"
          value={filters.query}
          onChange={(event) => onChange({ ...filters, query: event.target.value })}
        />
      </label>
      <label className="field">
        Độ tuổi
        <select className="inp" value={filters.ageBand}
          onChange={(event) => onChange({ ...filters, ageBand: event.target.value })}>
          <option value="">Tất cả</option>
          {ages.map((age) => <option key={age} value={age}>{ageBandOptionLabel(age)}</option>)}
        </select>
      </label>
      <label className="field">
        Thể loại
        <select className="inp" value={JSON.stringify(filters.genre) ?? ''}
          onChange={(event) => onChange({ ...filters, genre: genres[event.target.selectedIndex - 1] })}>
          <option value="">Tất cả</option>
          {genres.map((genre) => (
            <option key={JSON.stringify(genre)} value={JSON.stringify(genre)}>
              {genre ?? unclassifiedGenre}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Trạng thái
        <select className="inp" aria-label="Trạng thái" value={filters.status}
          onChange={(event) => onChange({ ...filters, status: event.target.value as ReadingFilters['status'] })}>
          <option value="published">Đang xuất bản</option>
          <option value="unpublished">Đã gỡ</option>
          <option value="all">Tất cả</option>
        </select>
      </label>
    </div>
  );
}
