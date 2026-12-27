import { describe, expect, it } from 'vitest';
import {
  defaultFilters,
  defaultSort,
  filterStories,
  hasActiveFilters,
  storyReadingAgeLabel,
  ageBandOptionLabel,
  sortStories,
  sumStories,
  type SortKey,
} from '@/app/features/staff/creator-reading/readingFilters';
import type { CreatorStoryReadingDto } from '@/app/types/backendContracts';

const bachDang: CreatorStoryReadingDto = {
  storyId: 1,
  title: 'Mưu lược trên dòng Bạch Đằng',
  ageBand: '9-10',
  genre: 'Lịch sử',
  isPublished: true,
  views: 12,
  completedReadings: 6,
  completionRate: 0.5,
  validReads: 4,
  favorites: 3,
};
const damSen: CreatorStoryReadingDto = {
  storyId: 2,
  title: 'Đầm sen',
  ageBand: '6-8',
  genre: null,
  isPublished: false,
  views: 8,
  completedReadings: 2,
  completionRate: 0.25,
  validReads: 1,
  favorites: 1,
};
const stories = [bachDang, damSen];

describe('bộ lọc lượt đọc', () => {
  it('hiện tuổi cụ thể nếu có, nếu thiếu thì dùng nhãn nhóm tuổi', () => {
    expect(storyReadingAgeLabel({ ageBand: '6-8', targetAge: 7 })).toBe('7 tuổi');
    expect(storyReadingAgeLabel({ ageBand: '6-8', targetAge: null })).toBe('6–8 tuổi');
    expect(storyReadingAgeLabel({ ageBand: '6-8' })).toBe('6–8 tuổi');
  });

  it('gắn nhãn nhóm cho lựa chọn bộ lọc độ tuổi', () => {
    expect(ageBandOptionLabel('9-10')).toBe('Nhóm 9–10 tuổi');
  });

  it('lọc truyện theo ageBand dù truyện có tuổi cụ thể', () => {
    const story = { ...damSen, targetAge: 7 };
    expect(filterStories([story], { ...defaultFilters, status: 'all', ageBand: '6-8' })).toEqual([story]);
  });

  it.each(['BẠCH đằng', 'bach dang', ' Bach Dang '])('tìm tên truyện với "%s"', (query) => {
    expect(filterStories(stories, { ...defaultFilters, query })).toEqual([bachDang]);
  });

  it('mặc định và ô tìm chỉ có khoảng trắng thì không coi là đang lọc', () => {
    expect(hasActiveFilters(defaultFilters)).toBe(false);
    expect(hasActiveFilters({ ...defaultFilters, query: '  ' })).toBe(false);
  });

  it.each([
    { query: 'sen' }, { ageBand: '6-8' }, { genre: 'Lịch sử' }, { genre: null },
    { status: 'published' as const }, { status: 'unpublished' as const },
  ])('coi %o là đang lọc', (filter) => {
    expect(hasActiveFilters({ ...defaultFilters, ...filter })).toBe(true);
  });

  it('kết hợp bộ lọc độ tuổi, thể loại và trạng thái', () => {
    expect(filterStories(stories, defaultFilters)).toEqual(stories);
    expect(filterStories(stories, { ...defaultFilters, status: 'published' })).toEqual([bachDang]);
    const all = { ...defaultFilters, status: 'all' } as const;
    expect(filterStories(stories, all)).toEqual(stories);
    expect(filterStories(stories, { ...all, ageBand: '6-8' })).toEqual([damSen]);
    expect(filterStories(stories, { ...all, genre: 'Lịch sử' })).toEqual([bachDang]);
    expect(filterStories(stories, { ...all, genre: null })).toEqual([damSen]);
    expect(filterStories(stories, { ...all, status: 'unpublished' })).toEqual([damSen]);
    expect(filterStories(stories, { ...all, ageBand: '6-8', genre: 'Lịch sử' })).toEqual([]);
  });

  it.each<SortKey>(['title', 'views', 'completedReadings', 'completionRate', 'validReads', 'favorites'])(
    'sắp xếp theo cả hai chiều của cột %s',
    (key) => {
      expect(sortStories(stories, { key, direction: 'asc' })).toEqual([damSen, bachDang]);
      expect(sortStories(stories, { key, direction: 'desc' })).toEqual([bachDang, damSen]);
      expect(stories).toEqual([bachDang, damSen]);
    },
  );

  it('dùng thứ tự tên tiếng Việt tăng dần khi số liệu bằng nhau', () => {
    const echCon = { ...bachDang, title: 'Ếch con', storyId: 3 };
    const dauBep = { ...bachDang, title: 'Đầu bếp', storyId: 4 };
    expect(sortStories([echCon, dauBep], defaultSort)).toEqual([dauBep, echCon]);
  });

  it('tính tổng và chia tổng lượt đọc xong cho tổng lượt xem', () => {
    expect(sumStories(stories)).toEqual({
      views: 20, completedReadings: 8, completionRate: 0.4, validReads: 5, favorites: 4,
    });
    expect(sumStories([{ ...bachDang, views: 0 }]).completionRate).toBe(0);
    expect(sumStories([])).toEqual({
      views: 0, completedReadings: 0, completionRate: 0, validReads: 0, favorites: 0,
    });
  });
});
