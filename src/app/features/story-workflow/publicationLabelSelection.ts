import type { ContentCategory } from '@/app/types/childProfile';
import { splitGenres } from '@/app/lib/storyRules';

/** Thể loại "A, B" của truyện → id nhãn nội dung trùng tên (không phân biệt hoa thường). */
export function labelIdsForGenre(genre: string, categories: ContentCategory[]) {
  const names = new Set(splitGenres(genre).map(name => name.toLowerCase()));
  return categories.filter(category => category.isActive && names.has(category.displayName.trim().toLowerCase())).map(category => category.id);
}

export type PublicationLabelSelection = { scope: string; ids: number[] } | null;

/** Server labels are defaults only; an explicit local choice (including empty) wins across refreshes. */
export function publicationLabelIds(selection: PublicationLabelSelection, scope: string, suggestedIds: number[], categories: ContentCategory[] | null) {
  const ids = selection?.scope === scope ? selection.ids : suggestedIds;
  return [...new Set(ids)].filter(id => !categories || categories.some(category => category.id === id && category.isActive));
}

export function togglePublicationLabel(selection: PublicationLabelSelection, scope: string, suggestedIds: number[], categories: ContentCategory[] | null, id: number): PublicationLabelSelection {
  const ids = publicationLabelIds(selection, scope, suggestedIds, categories);
  return { scope, ids: ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id] };
}
