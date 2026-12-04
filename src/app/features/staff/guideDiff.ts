import type { AuthoringGuide } from '@/app/types/backendContracts';

export type GuideChange = 'new' | 'edited' | 'unchanged';

const sig = (x: AuthoringGuide) => JSON.stringify([
  x.audienceRole, [...x.purposes].sort(), x.supportGroup, x.itemType, x.title, x.instruction, x.example ?? '',
  x.templateText ?? '', x.placeholderDefinitions.map(p => [p.key, p.label ?? '', p.hint ?? '']), x.order,
]);

/** So bản nháp với bản đang dùng theo `id`: mục mới, mục đã sửa và các mục bị xóa khỏi nháp. */
export function diffGuides(published: AuthoringGuide[], draft: AuthoringGuide[]) {
  const before = new Map(published.map(x => [x.id, x]));
  const byId: Record<string, GuideChange> = {};
  for (const x of draft) {
    const old = before.get(x.id);
    byId[x.id] = !old ? 'new' : sig(old) === sig(x) ? 'unchanged' : 'edited';
  }
  const kept = new Set(draft.map(x => x.id));
  return { byId, removed: published.filter(x => !kept.has(x.id)) };
}

const byOrder = (a: AuthoringGuide, b: AuthoringGuide) => a.order - b.order || a.id.localeCompare(b.id);

/** Gom theo nhóm hỗ trợ, trong nhóm sắp theo `order` rồi `id`. */
export function groupGuides(items: AuthoringGuide[]): Record<string, AuthoringGuide[]> {
  const out: Record<string, AuthoringGuide[]> = {};
  for (const x of [...items].sort(byOrder)) (out[x.supportGroup] ??= []).push(x);
  return out;
}

/** Id gợi ý dạng `events_template_04`; bỏ qua số đã dùng trong cùng nhóm và loại. */
export function nextGuideId(group: string, type: string, items: AuthoringGuide[]): string {
  const prefix = `${group}_${type}_`;
  const used = items.filter(x => x.id.startsWith(prefix)).map(x => Number(x.id.slice(prefix.length))).filter(Number.isInteger);
  return `${prefix}${String(Math.max(0, ...used) + 1).padStart(2, '0')}`;
}

/**
 * Đổi chỗ một mục với mục liền kề trong cùng nhóm. Trả về các mục cần lưu lại (đã đổi `order`),
 * hoặc null nếu mục đã ở đầu/cuối. Hai mục trùng `order` vẫn được tách ra.
 */
export function swapWithNeighbour(group: AuthoringGuide[], id: string, dir: 'up' | 'down'): AuthoringGuide[] | null {
  const sorted = [...group].sort(byOrder);
  const i = sorted.findIndex(x => x.id === id);
  const j = dir === 'up' ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= sorted.length) return null;
  const [lo, hi] = i < j ? [sorted[i], sorted[j]] : [sorted[j], sorted[i]];
  const first = lo.order;
  const second = Math.max(hi.order, first + 1);
  const moved = dir === 'up' ? { ...sorted[i], order: first } : { ...sorted[i], order: second };
  const other = dir === 'up' ? { ...sorted[j], order: second } : { ...sorted[j], order: first };
  return [moved, other];
}
