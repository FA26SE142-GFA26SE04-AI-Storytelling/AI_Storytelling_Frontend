import { describe, expect, it } from 'vitest';
import { AGE_FILTER_OPTIONS, familyToCard, genreFilterOptions, matchesAgeFilter, matchesGenreFilter, nextGenreFilter } from '@/app/lib/storyView';

describe('matchesAgeFilter', () => {
  it('mọi độ tuổi thì giữ mọi truyện', () => {
    expect(matchesAgeFilter({ targetAge: 7, ageBand: 'Age_6_8' }, '')).toBe(true);
    expect(matchesAgeFilter({ ageBand: '' }, '')).toBe(true);
  });

  it('truyện có tuổi đích chỉ khớp đúng tuổi đó, không theo nhóm', () => {
    expect(matchesAgeFilter({ targetAge: 7, ageBand: 'Age_6_8' }, '7')).toBe(true);
    expect(matchesAgeFilter({ targetAge: 7, ageBand: 'Age_6_8' }, '6')).toBe(false);
    expect(matchesAgeFilter({ targetAge: 7, ageBand: 'Age_6_8' }, '9')).toBe(false);
  });

  it('truyện cũ chưa có tuổi đích khớp khi tuổi chọn nằm trong nhóm', () => {
    expect(matchesAgeFilter({ targetAge: null, ageBand: 'Age_6_8' }, '6')).toBe(true);
    expect(matchesAgeFilter({ targetAge: null, ageBand: 'Age_6_8' }, '8')).toBe(true);
    expect(matchesAgeFilter({ targetAge: null, ageBand: 'Age_6_8' }, '9')).toBe(false);
    expect(matchesAgeFilter({ ageBand: '9-10' }, '10')).toBe(true);
    expect(matchesAgeFilter({ ageBand: '9-10' }, '8')).toBe(false);
  });

  it('không có tuổi lẫn nhóm thì không khớp tuổi cụ thể', () => {
    expect(matchesAgeFilter({ ageBand: '' }, '7')).toBe(false);
  });

  it('ô lọc liệt kê từng tuổi 6–10', () => {
    expect(AGE_FILTER_OPTIONS.map((o) => o.value)).toEqual(['', '6', '7', '8', '9', '10']);
  });
});

describe('lọc chủ đề', () => {
  it('liệt kê đủ danh mục theo thứ tự danh mục, kể cả chủ đề chưa có truyện nào', () => {
    const options = genreFilterOptions(['Cổ tích', 'Phiêu lưu', 'Đời sống hằng ngày'], []);
    expect(options.map((o) => o.value)).toEqual(['', 'Cổ tích', 'Phiêu lưu', 'Đời sống hằng ngày']);
    expect(options[0]).toEqual({ value: '', label: 'Mọi chủ đề' });
  });

  it('thêm chủ đề chỉ có trong truyện (tách chủ đề ghép), không lặp chủ đề đã có trong danh mục', () => {
    const options = genreFilterOptions(['Cổ tích'], ['Phiêu lưu, Động vật', 'Cổ tích', null, 'Động vật']);
    expect(options.map((o) => o.value)).toEqual(['', 'Cổ tích', 'Động vật', 'Phiêu lưu']);
  });

  it('danh mục chưa tải được thì vẫn có chủ đề của truyện', () => {
    expect(genreFilterOptions([], ['Ngụ ngôn']).map((o) => o.value)).toEqual(['', 'Ngụ ngôn']);
  });

  it('khớp khi truyện mang ít nhất một chủ đề được chọn', () => {
    expect(matchesGenreFilter('Phiêu lưu, Động vật', ['Động vật'])).toBe(true);
    expect(matchesGenreFilter('Phiêu lưu', ['Động vật', 'Phiêu lưu'])).toBe(true);
    expect(matchesGenreFilter('Phiêu lưu', ['Động vật', 'Cổ tích'])).toBe(false);
    expect(matchesGenreFilter(null, [])).toBe(true);
    expect(matchesGenreFilter(null, ['Cổ tích'])).toBe(false);
  });

  it('tích "Mọi chủ đề" thì bỏ hết, tích chủ đề thì bỏ "Mọi chủ đề"', () => {
    expect(nextGenreFilter([''], ['', 'Cổ tích'])).toEqual(['Cổ tích']);
    expect(nextGenreFilter(['Cổ tích'], ['Cổ tích', 'Ngụ ngôn'])).toEqual(['Cổ tích', 'Ngụ ngôn']);
    expect(nextGenreFilter(['Cổ tích', 'Ngụ ngôn'], ['Cổ tích', 'Ngụ ngôn', ''])).toEqual([]);
    expect(nextGenreFilter(['Cổ tích'], [])).toEqual([]);
    expect(nextGenreFilter([''], [])).toEqual([]);
  });
});

it('familyToCard giữ tuổi đích của truyện thủ công', () => {
  const card = familyToCard({ storyId: 1, authorUserId: 2, title: 'A', description: '', language: 'vi', ageBand: 'Age_6_8', genre: 'Cổ tích', createdAt: '2026-01-01', updatedAt: null, source: 'Manual', status: 'Draft', age: 7 });
  expect(card.raw.targetAge).toBe(7);
});
