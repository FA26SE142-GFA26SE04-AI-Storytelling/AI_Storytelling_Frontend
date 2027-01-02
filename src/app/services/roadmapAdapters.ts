import type * as B from '@/app/types/backendContracts';
import type { ChildRef } from '@/app/types/progress';
import type { RoadmapAddResult, RoadmapItem, RoadmapTemplate } from '@/app/types/progress';

const ageBand = (value: string) => value === '6-8' ? 'Age_6_8' : value === '9-10' ? 'Age_9_10' : value;

export function roadmapItems(dto: B.ChildRoadmapDto): RoadmapItem[] {
  const statuses: Record<string, RoadmapItem['status']> = { Waiting: 'queued', Open: 'open', Completed: 'completed', Skipped: 'skipped', Removed: 'removed' };
  return [...dto.openItems, ...dto.waiting, ...dto.history].map(i => ({
    id: i.id, childProfileId: dto.childProfileId, storyId: i.storyId, title: i.title ?? 'Truyện không còn khả dụng',
    position: i.position, status: statuses[i.status] ?? 'skipped', source: i.source === 'TemplateCopy' ? 'template' : 'parent',
    sourceTemplateId: null, note: i.note, dueDays: i.expectedDays, dueAt: i.expectedCompletionAt,
    openedAt: i.openedAt, completedAt: i.completedAt, skipReason: i.skipReason as RoadmapItem['skipReason'], isStoryAvailable: i.isStoryAvailable,
  }));
}
/** Backend trả một số cảnh báo dạng mã; các cảnh báo khác đã là câu tiếng Việt. */
const WARNING_TEXT: Record<string, string> = {
  reading_level_differs: 'Mức đọc của truyện khác mức đọc của bé. Bé vẫn đọc được, bạn có thể đồng hành cùng bé.',
  reading_level_outside_range: 'Mức đọc của bé nằm ngoài khoảng mức đọc của lộ trình này.',
  target_age_mismatch: 'Lộ trình này được soạn cho độ tuổi khác với tuổi của bé.',
};
export const roadmapWarningText = (w: string) => WARNING_TEXT[w] ?? w;
const warningsOf = (childProfileId: number, list: string[], children: ChildRef[]) =>
  list.map(w => ({ childProfileId, nickname: children.find(c => c.id === childProfileId)?.nickname ?? `#${childProfileId}`, text: roadmapWarningText(w) }));

export function roadmapAddResult(dto: B.AddRoadmapStoryResultDto, children: ChildRef[]): RoadmapAddResult {
  return {
    added: dto.results.filter(i => i.itemId !== null && ['Added', 'MovedToNext', 'Moved'].includes(i.outcome)).map(i => ({ childProfileId: i.childProfileId, itemId: i.itemId!, moved: i.outcome !== 'Added' })),
    skipped: dto.results.filter(i => !['Added', 'MovedToNext', 'Moved'].includes(i.outcome)).map(i => ({ childProfileId: i.childProfileId, nickname: children.find(c => c.id === i.childProfileId)?.nickname ?? `#${i.childProfileId}`, reason: i.message ?? i.skipCode ?? i.outcome })),
    warnings: dto.results.flatMap(i => warningsOf(i.childProfileId, i.warnings, children)),
  };
}
export function roadmapTemplate(dto: B.RoadmapLibraryDetailDto): RoadmapTemplate {
  return { id: dto.id, title: dto.name, description: dto.description ?? '', targetAgeBand: ageBand(dto.ageBand),
    readingLevelMin: dto.readingLevelMin, readingLevelMax: dto.readingLevelMax, topic: dto.categories.map(c => c.displayName).join(', '), defaultDaysPerStep: dto.defaultDaysPerStory,
    stories: dto.stories.map(s => ({ storyId: s.storyId, title: s.title ?? 'Truyện không còn khả dụng', ageBand: ageBand(s.ageBand), length: null, isAvailable: s.isAvailable })) };
}

export function roadmapCopyResult(dto: B.RoadmapCopyPlanDto, children: ChildRef[]): RoadmapAddResult {
  return {
    added: dto.children.flatMap(c => c.outcome === 'Copied' ? c.steps.filter(s => s.action === 'Copy').map(() => ({ childProfileId: c.childProfileId, itemId: null, moved: false })) : []),
    skipped: dto.children.flatMap(c => c.outcome !== 'Copied' ? [{ childProfileId: c.childProfileId, nickname: children.find(k => k.id === c.childProfileId)?.nickname ?? `#${c.childProfileId}`, reason: c.message ?? c.skipCode ?? c.outcome }] : c.steps.filter(s => s.action === 'Skip').map(s => ({ childProfileId: c.childProfileId, nickname: children.find(k => k.id === c.childProfileId)?.nickname ?? `#${c.childProfileId}`, reason: `${s.title ?? s.storyId}: ${s.message ?? s.skipCode ?? s.action}` }))),
    warnings: dto.children.flatMap(c => warningsOf(c.childProfileId, c.warnings, children)),
  };
}

export interface RoadmapStage { number: number; status: 'done' | 'current' | 'next'; items: RoadmapItem[] }

/** Gom truyện đã đọc / đang mở / đang chờ thành các chặng theo `position` (= số chặng). */
export function groupStages(items: RoadmapItem[]): RoadmapStage[] {
  const rank = { done: 0, next: 1, current: 2 } as const;
  const statusOf = (i: RoadmapItem) => i.status === 'completed' ? 'done' as const : i.status === 'open' ? 'current' as const : i.status === 'queued' ? 'next' as const : null;
  const byNumber = new Map<number, RoadmapStage>();
  for (const item of [...items].sort((a, b) => a.id - b.id)) {
    const status = statusOf(item);
    if (!status) continue;
    const stage = byNumber.get(item.position) ?? { number: item.position, status, items: [] };
    if (rank[status] > rank[stage.status]) stage.status = status;
    stage.items.push(item);
    byNumber.set(item.position, stage);
  }
  return [...byNumber.values()].sort((x, y) => x.number - y.number);
}

/** Đưa nhóm (chặng chờ) ở vị trí `from` sang vị trí `to`, các nhóm còn lại dồn theo; trả về bản mới (không sửa bản gốc). */
export function moveInLayout<T>(layout: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= layout.length || to >= layout.length) return layout;
  const next = [...layout];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/** Gộp kết quả của nhiều lần thêm (mỗi bé một lần) thành một kết quả để dùng chung màn hình báo kết quả. */
export function mergeRoadmapResults(parts: RoadmapAddResult[]): RoadmapAddResult {
  return {
    added: parts.flatMap(p => p.added),
    skipped: parts.flatMap(p => p.skipped),
    warnings: parts.flatMap(p => p.warnings ?? []),
  };
}
