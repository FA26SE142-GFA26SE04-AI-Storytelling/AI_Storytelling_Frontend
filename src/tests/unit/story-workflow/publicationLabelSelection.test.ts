import { expect, it } from 'vitest';
import { customGenresOf, labelIdsForGenre, publicationLabelIds, publicationLabelMax, suggestedPublicationLabelIds, togglePublicationLabel, type PublicationLabelSelection } from '@/app/features/story-workflow/publicationLabelSelection';

const categories = [
  { id: 1, code: 'ANIMALS', displayName: 'Động vật', isActive: true },
  { id: 2, code: 'FAMILY', displayName: 'Gia đình', isActive: true },
  { id: 3, code: 'OLD', displayName: 'Đã ngừng', isActive: false },
];
const scope = '13:48:97';

it('keeps edited labels through loading and repeated status or safety refreshes', () => {
  let selection: PublicationLabelSelection = null;
  expect(publicationLabelIds(selection, scope, [1], categories)).toEqual([1]);
  selection = togglePublicationLabel(selection, scope, [1], categories, 1);
  selection = togglePublicationLabel(selection, scope, [1], categories, 2);
  // status=null while refreshing, then the backend returns the original proposed labels again.
  for (const suggestions of [[], [1], [], [1], [1, 2]]) {
    expect(publicationLabelIds(selection, scope, suggestions, categories)).toEqual([2]);
  }
});

it('does not restore defaults when the user intentionally clears every label', () => {
  const selection = togglePublicationLabel(null, scope, [1], categories, 1);
  expect(publicationLabelIds(selection, scope, [], categories)).toEqual([]);
  expect(publicationLabelIds(selection, scope, [1], categories)).toEqual([]);
});

it('accepts asynchronous server defaults and catalog loading until the user makes a choice', () => {
  expect(publicationLabelIds(null, scope, [], null)).toEqual([]);
  expect(publicationLabelIds(null, scope, [1, 3, 99], null)).toEqual([1, 3, 99]);
  expect(publicationLabelIds(null, scope, [1, 3, 99], categories)).toEqual([1]);
  const selection = togglePublicationLabel(null, scope, [1], null, 2);
  expect(publicationLabelIds(selection, scope, [1], categories)).toEqual([1, 2]);
});

it.each(['14:48:97', '13:49:97', '13:48:98'])('does not carry local edits into another account/story/version: %s', nextScope => {
  const selection = { scope, ids: [2] };
  expect(publicationLabelIds(selection, nextScope, [1], categories)).toEqual([1]);
  const next = togglePublicationLabel(selection, nextScope, [1], categories, 1);
  expect(publicationLabelIds(next, nextScope, [1], categories)).toEqual([]);
});

it('does not submit labels retired by a catalog reload or mutate the saved local choice', () => {
  const selection = { scope, ids: [1, 2] };
  const refreshed = categories.map(category => category.id === 2 ? { ...category, isActive: false } : category);
  expect(publicationLabelIds(selection, scope, [1], refreshed)).toEqual([1]);
  expect(selection.ids).toEqual([1, 2]);
});

it('maps a multi-genre string to active label ids by name', () => {
  expect(labelIdsForGenre('Động vật, gia đình ,Đã ngừng, Không có', categories)).toEqual([1, 2]);
  expect(labelIdsForGenre('', categories)).toEqual([]);
});

it('thể loại tự nhập tính vào mức tối đa 3, nhưng luôn chừa một chỗ cho thể loại có sẵn', () => {
  const list = [{ id: 1, code: 'A', displayName: 'Phiêu lưu', isActive: true }];
  expect(customGenresOf('Trinh thám, phiêu lưu', list)).toEqual(['Trinh thám']);
  expect(publicationLabelMax('Phiêu lưu', list)).toBe(3);
  expect(publicationLabelMax('Trinh thám, Phiêu lưu', list)).toBe(2);
  expect(publicationLabelMax('A1, B1, C1', list)).toBe(1);
});

it('không cho chọn quá 3 nhãn, nhưng luôn bỏ bớt được', () => {
  const many = [1, 2, 3, 4].map(id => ({ id, code: `C${id}`, displayName: `Nhãn ${id}`, isActive: true }));
  let selection = togglePublicationLabel(null, scope, [1], many, 2);
  selection = togglePublicationLabel(selection, scope, [1], many, 3);
  expect(selection?.ids).toEqual([1, 2, 3]);
  expect(togglePublicationLabel(selection, scope, [1], many, 4)?.ids).toEqual([1, 2, 3]);
  expect(togglePublicationLabel(selection, scope, [1], many, 2)?.ids).toEqual([1, 3]);
});

it('giữ thể loại đã gửi lần trước khi sang phiên bản mới, chưa gửi lần nào thì theo bước 1', () => {
  // Thể loại bước 1 là tự nhập: không suy ra được gì, trước đây mất lựa chọn cũ sau khi sửa tranh.
  expect(suggestedPublicationLabelIds([2], 'Trinh thám - Khám phá', categories)).toEqual([2]);
  expect(suggestedPublicationLabelIds([2], 'Động vật', categories)).toEqual([2]);
  expect(suggestedPublicationLabelIds([], 'Động vật', categories)).toEqual([1]);
  // Thể loại cũ đã ngừng dùng thì quay về thể loại ở bước 1.
  expect(suggestedPublicationLabelIds([3, 99], 'Động vật', categories)).toEqual([1]);
  expect(suggestedPublicationLabelIds([2], '', null)).toEqual([2]);
});
