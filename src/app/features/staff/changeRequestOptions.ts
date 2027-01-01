import type * as B from '@/app/types/backendContracts';
import { quizAnswerText } from '@/app/lib/storyRules';
import { LISTENING_TYPE_LABELS, listeningOptionLabels, listeningPromptLabel } from '@/app/types/aiStory';

export type ChangeReviewItem =
  | { kind: 'PublicStoryReview'; data: B.PublicReviewPackageDto }
  | { kind: 'RoadmapTemplateReview'; data: B.RoadmapReviewPackageDto };

export type ChangePartConfig = {
  value: string;
  label: string;
  requiresTarget: boolean;
  emptyMessage?: string;
};

export type ChangeTargetOption = {
  value: string;
  id: number;
  label: string;
  previewTitle: string;
  previewBody: string;
  previewMeta?: string;
  /** Chữ của cảnh (chỉ với các mục cảnh): dùng để kiểm câu trích có nằm trong cảnh không. */
  sceneText?: string;
  /** Tranh của cảnh (chỉ với loại Tranh của cảnh) để người duyệt nhìn đúng tranh đang đánh dấu. */
  images?: string[];
};

/** Một dòng vị trí lỗi đang soạn trong hộp thoại (nhiều dòng cho cùng một yêu cầu). */
export interface ChangePartDraft {
  severity?: 'Minor' | 'Safety';
  safetyReasons?: string[];
  key: string;
  partType: string;
  targetId: string;
  quote: string;
  note: string;
}

export const MAX_CHANGE_PARTS = 50;
export const MAX_PART_NOTE = 1000;
export const MAX_QUOTE = 500;
export const MAX_GENERAL_NOTE = 2000;

let draftSeq = 0;
export function newPartDraft(partType = '', targetId = ''): ChangePartDraft {
  draftSeq += 1;
  return { key: `part-${draftSeq}`, partType, targetId, quote: '', note: '' };
}

export type ValidChangeRequestPayload =
  | { ok: true; kind: 'PublicStoryReview'; body: B.RequestChangesDto }
  | { ok: true; kind: 'RoadmapTemplateReview'; body: B.RequestRoadmapChangesDto };

export type ChangeRequestBuildResult =
  | ValidChangeRequestPayload
  | { ok: false; error: string };

/**
 * Lộ trình dùng một phần (partType / targetId / note, ghi chú cũng là ghi chú chung).
 * Duyệt truyện dùng generalNote và nhiều dòng `parts`.
 */
export interface ChangeDialogState {
  readingMediaOnlyVerified: boolean;
  partType: string;
  targetId: string;
  note: string;
  generalNote: string;
  parts: ChangePartDraft[];
  localError: string;
  targetVersionId: number | null;
}

export type ChangeDialogAction =
  | { type: 'verifyReadingMediaOnly'; verified: boolean }
  | { type: 'setPartType'; partType: string }
  | { type: 'setTargetId'; targetId: string }
  | { type: 'setNote'; note: string }
  | { type: 'setGeneralNote'; note: string }
  | { type: 'setParts'; parts: ChangePartDraft[] }
  | { type: 'setTargetVersionId'; targetVersionId: number | null }
  | { type: 'setError'; error: string }
  | { type: 'reset'; item: ChangeReviewItem; initialNote?: string; initialPartType?: string; initialTargetId?: string; carriedCount?: number; initialParts?: ChangePartDraft[] };

const PUBLIC_PARTS: ChangePartConfig[] = [
  { value: 'metadata', label: 'Thông tin chung (tiêu đề, mô tả, thể loại)', requiresTarget: false },
  { value: 'cover', label: 'Ảnh bìa', requiresTarget: false },
  { value: 'scene_text', label: 'Chữ của cảnh', requiresTarget: true, emptyMessage: 'Truyện này chưa có cảnh nào để yêu cầu sửa chữ.' },
  { value: 'scene_image', label: 'Tranh của cảnh', requiresTarget: true, emptyMessage: 'Truyện này chưa có cảnh nào để yêu cầu sửa tranh.' },
  { value: 'quiz', label: 'Câu đố', requiresTarget: true, emptyMessage: 'Truyện này chưa có câu đố nào để yêu cầu sửa.' },
  { value: 'vocabulary', label: 'Từ vựng', requiresTarget: true, emptyMessage: 'Truyện này chưa có từ vựng nào để yêu cầu sửa.' },
  { value: 'listening', label: 'Câu hỏi tương tác khi nghe', requiresTarget: true, emptyMessage: 'Truyện này chưa có tương tác khi nghe nào để yêu cầu sửa.' },
];

const ROADMAP_PARTS: ChangePartConfig[] = [
  { value: 'name_description', label: 'Tên và mô tả lộ trình', requiresTarget: false },
  { value: 'order', label: 'Thứ tự các truyện', requiresTarget: false },
  { value: 'age_level', label: 'Độ tuổi và mức đọc', requiresTarget: false },
  { value: 'story', label: 'Một truyện trong lộ trình', requiresTarget: true, emptyMessage: 'Lộ trình này chưa có truyện nào để yêu cầu sửa.' },
];

const clean = (raw: string | null | undefined): string => (raw ?? '').replace(/\s+/g, ' ').trim();

function snippet(raw: string | null | undefined, max = 64): string {
  const text = clean(raw);
  if (!text) return '';
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export function parseChoices(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
  } catch { /* giữ fallback chuỗi ngăn cách | */ }
  return raw.split('|').map(x => x.trim()).filter(Boolean);
}

/** Chỉ gắn hậu tố thứ tự khi hai mục khác ID có cùng nhãn hiển thị để dễ phân biệt trong danh sách. */
function disambiguateLabels(items: ChangeTargetOption[]): ChangeTargetOption[] {
  const counts = new Map<string, number>();
  for (const it of items) counts.set(it.label, (counts.get(it.label) ?? 0) + 1);
  const seen = new Map<string, number>();
  return items.map(it => {
    if ((counts.get(it.label) ?? 0) <= 1) return it;
    const ord = (seen.get(it.label) ?? 0) + 1;
    seen.set(it.label, ord);
    return { ...it, label: `${it.label} (mục ${ord})` };
  });
}

export function changePartConfigs(kind: ChangeReviewItem['kind'], readingMediaOnly = false): ChangePartConfig[] {
  if (kind === 'RoadmapTemplateReview') return ROADMAP_PARTS;
  return readingMediaOnly
    ? PUBLIC_PARTS.filter(({ value }) => !['quiz', 'vocabulary', 'listening'].includes(value))
    : PUBLIC_PARTS;
}

export function defaultPartTypeFor(kind: ChangeReviewItem['kind']): string {
  return changePartConfigs(kind)[0].value;
}

export function changeTargetOptions(item: ChangeReviewItem, partType: string): ChangeTargetOption[] {
  if (item.kind === 'RoadmapTemplateReview') {
    if (partType !== 'story') return [];
    const stories = [...item.data.stories].sort((a, b) => a.position - b.position);
    return disambiguateLabels(stories.map(s => {
      const title = clean(s.title) || 'Truyện chưa có tên';
      const meta = [
        s.ageBand ? `Độ tuổi ${s.ageBand}` : null,
        s.readingLevel != null ? `Mức đọc ${s.readingLevel}` : null,
        s.days != null ? `${s.days} ngày` : null,
        s.isEligible ? 'Đủ điều kiện' : 'Không còn đủ điều kiện',
      ].filter(Boolean).join(' · ');
      return {
        value: String(s.storyId),
        id: s.storyId,
        label: `Vị trí ${s.position} — ${snippet(title, 64)}`,
        previewTitle: `Vị trí ${s.position}: ${title}`,
        previewBody: title,
        previewMeta: meta,
      };
    }));
  }

  const d = item.data;
  if (partType === 'scene_text' || partType === 'scene_image') {
    const scenes = [...d.scenes].sort((a, b) => a.sceneIndex - b.sceneIndex);
    return disambiguateLabels(scenes.map((scene, idx) => {
      const body = clean(scene.sceneText) || 'Cảnh này chưa có nội dung chữ.';
      const head = snippet(scene.sceneText, 64) || 'Chưa có nội dung chữ';
      const meta = partType === 'scene_image'
        ? [`Vị trí ${idx + 1}/${scenes.length}`, `${scene.illustrations.length} tranh minh hoạ`, clean(scene.visualDescription) ? `Mô tả tranh: ${clean(scene.visualDescription)}` : null].filter(Boolean).join(' · ')
        : `Vị trí ${idx + 1}/${scenes.length} · ${scene.sceneText.trim().length} ký tự`;
      return {
        value: String(scene.sceneId),
        id: scene.sceneId,
        label: `Cảnh ${scene.sceneIndex + 1} — ${head}`,
        previewTitle: `Cảnh ${scene.sceneIndex + 1}`,
        previewBody: body,
        previewMeta: meta,
        sceneText: scene.sceneText,
        ...(partType === 'scene_image' && { images: scene.illustrations.map(i => i.url).filter((url): url is string => !!url) }),
      };
    }));
  }

  if (partType === 'quiz') {
    return disambiguateLabels(d.quizzes.map((q, idx) => {
      const question = clean(q.question);
      const choices = parseChoices(q.choices);
      const meta = [
        `Câu đố ${idx + 1}/${d.quizzes.length}`,
        q.correctAnswer ? `Đáp án đúng: ${quizAnswerText(clean(q.correctAnswer))}` : null,
        choices.length > 0 ? `Lựa chọn: ${choices.join(' / ')}` : null,
      ].filter(Boolean).join(' · ');
      return {
        value: String(q.id),
        id: q.id,
        label: snippet(question, 76) || `Câu đố thứ ${idx + 1}`,
        previewTitle: `Câu đố ${idx + 1}/${d.quizzes.length}`,
        previewBody: question || 'Chưa có nội dung câu hỏi.',
        previewMeta: meta,
      };
    }));
  }

  if (partType === 'vocabulary') {
    return disambiguateLabels(d.vocabulary.map((v, idx) => {
      const term = clean(v.term) || `Từ vựng thứ ${idx + 1}`;
      const def = clean(v.definition);
      return {
        value: String(v.id),
        id: v.id,
        label: `${term} — ${snippet(def, 60) || 'Chưa có định nghĩa'}`,
        previewTitle: term,
        previewBody: def || 'Chưa có định nghĩa.',
        previewMeta: `Mục ${idx + 1}/${d.vocabulary.length}`,
      };
    }));
  }

  if (partType === 'listening') {
    const list = d.listeningInteractions ?? [];
    return disambiguateLabels(list.map((it, idx) => {
      const kindLabel = LISTENING_TYPE_LABELS[it.type] ?? (clean(it.type) || 'Tương tác');
      const prompt = clean(it.prompt);
      const quote = clean(it.sourceQuote);
      const label = prompt
        ? `${kindLabel} — ${snippet(prompt, 64)}`
        : quote
          ? `${kindLabel} — “${snippet(quote, 56)}”`
          : `${kindLabel} #${idx + 1}`;
      const optionLabels = listeningOptionLabels(it.type, it.options);
      const bodyParts = [
        prompt ? `${listeningPromptLabel(it.type)}: ${prompt}` : null,
        quote ? `Đoạn trích: “${quote}”` : null,
        clean(it.hiddenWord) ? `Từ cần điền: ${clean(it.hiddenWord)}` : null,
      ].filter(Boolean);
      const meta = [
        it.characterName ? `Nhân vật: ${clean(it.characterName)}` : null,
        ...it.options.map((o, i) => (clean(o.text) ? `${optionLabels[i]}: ${clean(o.text)}` : null)),
      ].filter(Boolean).join(' · ');
      return {
        value: String(it.id),
        id: it.id,
        label,
        previewTitle: `${kindLabel} (${idx + 1}/${list.length})`,
        previewBody: bodyParts.join('\n') || 'Tương tác chưa có câu hỏi hoặc đoạn trích.',
        previewMeta: meta || undefined,
      };
    }));
  }

  return [];
}

const collapse = (raw: string): string => raw.replace(/\s+/g, ' ').trim();

export type ChangePartsResult = { ok: true; parts: B.ChangeRequestPartDto[] } | { ok: false; error: string };

/**
 * Kiểm các dòng vị trí lỗi theo luật của backend (tối đa 50 dòng kể cả mục chuyển từ vòng trước; ghi chú 1..1000;
 * câu trích ≤ 500 ký tự, chỉ với chữ của cảnh và phải nằm trong cảnh) rồi dựng `parts` gửi đi.
 * `carriedCount` là số mục Chưa đạt của vòng trước sẽ tự chuyển sang: khi có thì được phép không thêm dòng mới.
 */
export function validateChangeParts(
  rows: ChangePartDraft[],
  configs: ChangePartConfig[],
  targetsFor: (partType: string) => ChangeTargetOption[],
  carriedCount = 0,
): ChangePartsResult {
  if (rows.length + carriedCount === 0) return { ok: false, error: 'Vui lòng thêm ít nhất một vị trí cần sửa.' };
  if (rows.length + carriedCount > MAX_CHANGE_PARTS) {
    return { ok: false, error: `Tối đa ${MAX_CHANGE_PARTS} vị trí cần sửa trong một lần (đã gồm các mục chuyển từ vòng trước).` };
  }
  const parts: B.ChangeRequestPartDto[] = [];
  for (const [index, row] of rows.entries()) {
    const at = `Vị trí ${index + 1}`;
    const cfg = configs.find(c => c.value === row.partType);
    if (!cfg) return { ok: false, error: `${at}: loại phần cần sửa không hợp lệ.` };
    let partId: number | null = null;
    let sceneText: string | undefined;
    if (cfg.requiresTarget) {
      const options = targetsFor(cfg.value);
      if (options.length === 0) return { ok: false, error: `${at}: ${cfg.emptyMessage ?? 'không có nội dung phù hợp trong gói duyệt.'}` };
      const chosen = options.find(o => o.value === row.targetId);
      if (!chosen) return { ok: false, error: `${at}: vui lòng chọn nội dung cần sửa thuộc gói duyệt hiện tại.` };
      partId = chosen.id;
      sceneText = chosen.sceneText;
    }
    const note = row.note.trim();
    if (!note) return { ok: false, error: `${at}: vui lòng nhập nội dung cần sửa.` };
    if (note.length > MAX_PART_NOTE) return { ok: false, error: `${at}: nội dung cần sửa tối đa 1.000 ký tự.` };
    const part: B.ChangeRequestPartDto = { partType: cfg.value, partId, note };
    const quote = cfg.value === 'scene_text' ? collapse(row.quote) : '';
    if (quote) {
      if (quote.length > MAX_QUOTE) return { ok: false, error: `${at}: câu trích tối đa 500 ký tự.` };
      if (sceneText !== undefined && !collapse(sceneText).includes(quote)) {
        return { ok: false, error: `${at}: câu trích không có trong chữ của cảnh đã chọn.` };
      }
      part.quote = quote;
    }
    if (row.severity === 'Safety') {
      if (!row.safetyReasons?.length) return { ok: false, error: `${at}: chọn ít nhất một lý do an toàn.` };
      part.severity = 'Safety';
      part.safetyReasons = row.safetyReasons;
    }
    parts.push(part);
  }
  return { ok: true, parts };
}

export interface PublicChangeInput {
  generalNote: string;
  parts: ChangePartDraft[];
  targetVersionId?: number | null;
  readingMediaOnlyVerified?: boolean;
  /** Kết luận cho từng mục lỗi vòng trước (chỉ gửi khi hồ sơ có previousFindings). */
  findingVerdicts?: B.FindingVerdictDto[];
  /** Số mục Chưa đạt tự chuyển sang vòng này (đếm vào giới hạn 50 và cho phép không thêm dòng mới). */
  carriedCount?: number;
}

/** Dựng body Yêu cầu chỉnh sửa của Duyệt truyện: ghi chú chung riêng, mỗi vị trí có ghi chú riêng, backend tự suy ra violatedParts. */
export function buildPublicChangeRequest(data: B.PublicReviewPackageDto, input: PublicChangeInput): ChangeRequestBuildResult {
  const generalNote = input.generalNote.trim();
  if (!generalNote) return { ok: false, error: 'Vui lòng nhập ghi chú chung.' };
  if (generalNote.length > MAX_GENERAL_NOTE) return { ok: false, error: 'Ghi chú chung tối đa 2.000 ký tự.' };
  const item: ChangeReviewItem = { kind: 'PublicStoryReview', data };
  const readingMediaOnly = data.readingMediaOnly === true;
  const checked = validateChangeParts(
    input.parts,
    changePartConfigs('PublicStoryReview', readingMediaOnly),
    partType => changeTargetOptions(item, partType),
    input.carriedCount ?? 0,
  );
  if (!checked.ok) return checked;
  return {
    ok: true,
    kind: 'PublicStoryReview',
    body: {
      generalNote,
      parts: checked.parts,
      targetVersionId: input.targetVersionId ?? data.storyVersionId,
      ...(readingMediaOnly ? { readingMediaOnlyVerified: input.readingMediaOnlyVerified } : {}),
      ...(input.findingVerdicts?.length ? { findingVerdicts: input.findingVerdicts } : {}),
    },
  };
}

/** Một phần + một ghi chú (ghi chú cũng là ghi chú chung): Lộ trình dùng trực tiếp, Duyệt truyện chuyển sang `buildPublicChangeRequest`. */
export function buildChangeRequestPayload(
  item: ChangeReviewItem,
  partType: string,
  targetId: string,
  rawNote: string,
  options?: { targetVersionId?: number | null; readingMediaOnlyVerified?: boolean },
): ChangeRequestBuildResult {
  const note = rawNote.trim();
  if (!note) return { ok: false, error: 'Vui lòng nhập nội dung cần sửa.' };
  if (note.length > MAX_PART_NOTE) return { ok: false, error: 'Nội dung cần sửa tối đa 1.000 ký tự.' };

  if (item.kind === 'PublicStoryReview') {
    return buildPublicChangeRequest(item.data, {
      generalNote: note,
      parts: [{ ...newPartDraft(partType, targetId), note }],
      targetVersionId: options?.targetVersionId,
      readingMediaOnlyVerified: options?.readingMediaOnlyVerified,
    });
  }

  const cfg = changePartConfigs(item.kind).find(c => c.value === partType);
  if (!cfg) return { ok: false, error: 'Loại phần cần sửa không hợp lệ.' };
  if (!cfg.requiresTarget) {
    return { ok: true, kind: 'RoadmapTemplateReview', body: { generalNote: note, parts: [{ partType, storyId: null, action: null, note }] } };
  }
  const optionsList = changeTargetOptions(item, partType);
  if (optionsList.length === 0) {
    return { ok: false, error: cfg.emptyMessage ?? 'Không có nội dung phù hợp trong gói duyệt.' };
  }
  const chosen = optionsList.find(o => o.value === targetId);
  if (!chosen) {
    return { ok: false, error: 'Vui lòng chọn nội dung cần sửa thuộc gói duyệt hiện tại.' };
  }
  return { ok: true, kind: 'RoadmapTemplateReview', body: { generalNote: note, parts: [{ partType, storyId: chosen.id, action: 'replace', note }] } };
}

/** Các loại vị trí chọn được ở Báo cáo nội dung: Thông tin chung và Ảnh bìa luôn có; phần còn lại cần gói báo cáo kèm mã cảnh / mục. */
export function reportedPartConfigs(detail: B.ContentReportDetailDto): ChangePartConfig[] {
  const has = (partType: string) => reportedTargetOptions(detail, partType).length > 0;
  return changePartConfigs('PublicStoryReview', detail.readingMediaOnly === true)
    .filter(cfg => !cfg.requiresTarget || has(cfg.value));
}

/** Danh sách vị trí chọn được theo loại; mục nào thiếu mã (gói báo cáo cũ) thì bị bỏ qua nên danh sách có thể rỗng. */
export function reportedTargetOptions(detail: B.ContentReportDetailDto, partType: string): ChangeTargetOption[] {
  if (partType === 'scene_text' || partType === 'scene_image') {
    const scenes = detail.scenes.filter(s => s.sceneId != null).sort((a, b) => a.sceneIndex - b.sceneIndex);
    return disambiguateLabels(scenes.map(s => ({
      value: String(s.sceneId), id: s.sceneId!, label: `Cảnh ${s.sceneIndex + 1} — ${snippet(s.text, 64) || 'Chưa có nội dung chữ'}`,
      previewTitle: `Cảnh ${s.sceneIndex + 1}`, previewBody: clean(s.text) || 'Cảnh này chưa có nội dung chữ.', sceneText: s.text,
      ...(partType === 'scene_image' && { images: s.imageUrls }),
    })));
  }
  if (partType === 'quiz') {
    return disambiguateLabels(detail.quizzes.filter(q => q.id != null).map((q, idx) => ({
      value: String(q.id), id: q.id!, label: snippet(q.question, 76) || `Câu đố thứ ${idx + 1}`,
      previewTitle: `Câu đố ${idx + 1}`, previewBody: clean(q.question) || 'Chưa có nội dung câu hỏi.',
    })));
  }
  if (partType === 'vocabulary') {
    return disambiguateLabels(detail.vocabulary.filter(v => v.id != null).map((v, idx) => ({
      value: String(v.id), id: v.id!, label: `${clean(v.term) || `Từ vựng thứ ${idx + 1}`} — ${snippet(v.definition, 60) || 'Chưa có định nghĩa'}`,
      previewTitle: clean(v.term) || `Từ vựng thứ ${idx + 1}`, previewBody: clean(v.definition) || 'Chưa có định nghĩa.',
    })));
  }
  if (partType === 'listening') {
    return disambiguateLabels((detail.listening ?? []).filter(it => it.id != null).map((it, idx) => {
      const kindLabel = LISTENING_TYPE_LABELS[it.type] ?? (clean(it.type) || 'Tương tác');
      const prompt = clean(it.prompt);
      return {
        value: String(it.id), id: it.id!, label: prompt ? `${kindLabel} — ${snippet(prompt, 64)}` : `${kindLabel} #${idx + 1}`,
        previewTitle: kindLabel, previewBody: prompt || clean(it.sourceQuote) || 'Tương tác chưa có câu hỏi hoặc đoạn trích.',
      };
    }));
  }
  return [];
}

export function createChangeDialogState(
  item: ChangeReviewItem,
  initialNote = '',
  initialPartType?: string,
  initialTargetId = '',
  carriedCount = 0,
  initialParts: ChangePartDraft[] = [],
): ChangeDialogState {
  const configs = changePartConfigs(item.kind, item.kind === 'PublicStoryReview' && item.data.readingMediaOnly === true);
  const validPart = configs.some(c => c.value === initialPartType) ? initialPartType! : configs[0].value;
  const isPublic = item.kind === 'PublicStoryReview';
  return {
    readingMediaOnlyVerified: false,
    partType: validPart,
    targetId: initialTargetId,
    note: isPublic ? '' : initialNote,
    generalNote: isPublic ? initialNote : '',
    // Có mục Chưa đạt chuyển sang thì không bắt buộc thêm dòng mới; ngược lại bắt đầu với một dòng trống.
    // Đã đánh dấu sẵn lúc xem/nghe thì mở hộp thoại với đúng các mục đó.
    parts: !isPublic ? [] : initialParts.length > 0 ? initialParts : carriedCount === 0 ? [newPartDraft(validPart, initialTargetId)] : [],
    localError: '',
    targetVersionId: isPublic ? item.data.storyVersionId : null,
  };
}

export function changeDialogReducer(state: ChangeDialogState, action: ChangeDialogAction): ChangeDialogState {
  switch (action.type) {
    case 'verifyReadingMediaOnly':
      return { ...state, readingMediaOnlyVerified: action.verified, localError: '' };
    case 'setPartType':
      return { ...state, readingMediaOnlyVerified: false, partType: action.partType, targetId: '', localError: '' };
    case 'setTargetId':
      return { ...state, targetId: action.targetId, localError: '', readingMediaOnlyVerified: false };
    case 'setNote':
      return { ...state, note: action.note, localError: '', readingMediaOnlyVerified: false };
    case 'setGeneralNote':
      return { ...state, generalNote: action.note, localError: '', readingMediaOnlyVerified: false };
    case 'setParts':
      return { ...state, parts: action.parts, localError: '', readingMediaOnlyVerified: false };
    case 'setTargetVersionId':
      return { ...state, targetVersionId: action.targetVersionId, localError: '', readingMediaOnlyVerified: false };
    case 'setError':
      return { ...state, localError: action.error };
    case 'reset':
      return createChangeDialogState(action.item, action.initialNote ?? '', action.initialPartType, action.initialTargetId ?? '', action.carriedCount ?? 0, action.initialParts);
  }
}

export async function submitChangeRequest(
  send: () => Promise<boolean>,
  isInFlight: () => boolean,
  setInFlight: (busy: boolean) => void,
  onSuccessClose: () => void,
): Promise<boolean> {
  if (isInFlight()) return false;
  setInFlight(true);
  try {
    const ok = await send();
    if (ok) onSuccessClose();
    return ok;
  } finally {
    setInFlight(false);
  }
}
