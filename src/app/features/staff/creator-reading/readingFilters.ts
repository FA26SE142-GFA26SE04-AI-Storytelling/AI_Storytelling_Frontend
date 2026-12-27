import { foldSearchText } from '@/app/lib/searchText';
import type { CreatorStoryReadingDto } from '@/app/types/backendContracts';

export type ReadingFilters = {
  query: string;
  ageBand: string;
  genre: string | null | undefined;
  status: 'published' | 'unpublished' | 'all';
};

export type SortKey = 'title' | 'views' | 'completedReadings' | 'completionRate' | 'validReads' | 'favorites';
export type ReadingSort = { key: SortKey; direction: 'asc' | 'desc' };

export const defaultFilters: ReadingFilters = {
  query: '',
  ageBand: '',
  genre: undefined,
  status: 'all',
};
export const defaultSort: ReadingSort = { key: 'validReads', direction: 'desc' };
export const unclassifiedGenre = 'Chưa phân loại';

const vietnamese = new Intl.Collator('vi');

export function ageBandLabel(ageBand: string) {
  return `${ageBand.replace('-', '–')} tuổi`;
}

export function storyReadingAgeLabel(story: Pick<CreatorStoryReadingDto, 'ageBand' | 'targetAge'>): string {
  return story.targetAge != null ? `${story.targetAge} tuổi` : ageBandLabel(story.ageBand);
}

export function ageBandOptionLabel(ageBand: string): string {
  return `Nhóm ${ageBandLabel(ageBand)}`;
}

/** `genre: null` là đang lọc truyện chưa phân loại, `undefined` là không lọc. */
export function hasActiveFilters({ query, ageBand, genre, status }: ReadingFilters): boolean {
  return query.trim() !== '' || ageBand !== '' || genre !== undefined || status !== 'all';
}

export function filterStories(stories: readonly CreatorStoryReadingDto[], filters: ReadingFilters) {
  const query = foldSearchText(filters.query.trim());
  return stories.filter((story) =>
    (!query || foldSearchText(story.title).includes(query))
    && (!filters.ageBand || story.ageBand === filters.ageBand)
    && (filters.genre === undefined || story.genre === filters.genre)
    && (filters.status === 'all' || story.isPublished === (filters.status === 'published')),
  );
}

export function sortStories(stories: readonly CreatorStoryReadingDto[], { key, direction }: ReadingSort) {
  const sign = direction === 'asc' ? 1 : -1;
  return [...stories].sort((a, b) => {
    const byTitle = vietnamese.compare(a.title, b.title);
    if (key === 'title') return sign * byTitle;
    return sign * (a[key] - b[key]) || byTitle;
  });
}

export function sumStories(stories: readonly CreatorStoryReadingDto[]) {
  const totals = { views: 0, completedReadings: 0, validReads: 0, favorites: 0, completionRate: 0 };
  for (const story of stories) {
    totals.views += story.views;
    totals.completedReadings += story.completedReadings;
    totals.validReads += story.validReads;
    totals.favorites += story.favorites;
  }
  totals.completionRate = totals.views === 0 ? 0 : totals.completedReadings / totals.views;
  return totals;
}
