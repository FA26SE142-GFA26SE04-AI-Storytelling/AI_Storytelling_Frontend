import type { ContentCategory } from '@/app/types/childProfile';
import { GENRE_MAX_PICKS, splitGenres } from '@/app/lib/storyRules';

/** Thể loại "A, B" của truyện → id nhãn nội dung trùng tên (không phân biệt hoa thường). */
export function labelIdsForGenre(genre: string, categories: ContentCategory[]) {
  const names = new Set(splitGenres(genre).map(name => name.toLowerCase()));
  return categories.filter(category => category.isActive && names.has(category.displayName.trim().toLowerCase())).map(category => category.id);
}

/** Thể loại tự nhập ở bước Ý tưởng, tức là không trùng tên thể loại nào trong danh mục. */
export function customGenresOf(genre: string, categories: ContentCategory[]) {
  const names = new Set(categories.filter(category => category.isActive).map(category => category.displayName.trim().toLowerCase()));
  return splitGenres(genre).filter(name => !names.has(name.toLowerCase()));
}

/**
 * Số thể loại có sẵn chọn được khi gửi duyệt: thể loại tự nhập cũng tính vào mức tối đa của bước Ý tưởng,
 * nhưng luôn chừa ít nhất một chỗ vì backend cần một thể loại trong danh mục để lọc truyện cho bé.
 */
export const publicationLabelMax = (genre: string, categories: ContentCategory[]) =>
  Math.max(1, GENRE_MAX_PICKS - customGenresOf(genre, categories).length);

export type PublicationLabelSelection = { scope: string; ids: number[] } | null;

/** Thể loại chọn sẵn khi gửi duyệt: ưu tiên bộ đã gửi lần gần nhất (kể cả khi đã sang phiên bản mới), chưa từng gửi thì theo thể loại ở bước 1. */
export function suggestedPublicationLabelIds(lastProposedIds: number[], genre: string, categories: ContentCategory[] | null) {
  const last = publicationLabelIds(null, '', lastProposedIds, categories);
  return last.length > 0 || !categories ? last : labelIdsForGenre(genre, categories);
}

/** Server labels are defaults only; an explicit local choice (including empty) wins across refreshes. */
export function publicationLabelIds(selection: PublicationLabelSelection, scope: string, suggestedIds: number[], categories: ContentCategory[] | null) {
  const ids = selection?.scope === scope ? selection.ids : suggestedIds;
  return [...new Set(ids)].filter(id => !categories || categories.some(category => category.id === id && category.isActive));
}

/** Bấm một thể loại: đang chọn thì bỏ, chưa chọn thì thêm nếu chưa đủ số tối đa. */
export function togglePublicationLabel(selection: PublicationLabelSelection, scope: string, suggestedIds: number[], categories: ContentCategory[] | null, id: number, max = GENRE_MAX_PICKS): PublicationLabelSelection {
  const ids = publicationLabelIds(selection, scope, suggestedIds, categories);
  if (ids.includes(id)) return { scope, ids: ids.filter(value => value !== id) };
  return { scope, ids: ids.length < max ? [...ids, id] : ids };
}
