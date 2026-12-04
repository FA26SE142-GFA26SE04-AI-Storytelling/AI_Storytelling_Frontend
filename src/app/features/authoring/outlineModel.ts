import type * as B from '@/app/types/backendContracts';

export const OUTLINE_GROUPS = [
  ['starting_point', 'Điểm xuất phát', 'Ai là nhân vật chính? Bé hoặc bạn nhỏ đang ở đâu?'],
  ['opening', 'Mở đầu', 'Câu chuyện bắt đầu thế nào?'],
  ['events', 'Diễn biến', 'Chuyện gì xảy ra? Rồi sao nữa?'],
  ['emotion', 'Cảm xúc', 'Nhân vật cảm thấy thế nào?'],
  ['dialogue', 'Lời thoại', 'Ai nói gì với ai?'],
  ['transition', 'Chuyển cảnh', 'Từ nơi này sang nơi khác ra sao?'],
  ['ending', 'Kết thúc', 'Câu chuyện khép lại thế nào?'],
] as const;

export const emptyOutline = (): B.OutlineInput => ({ templateId: null, catalogVersion: null,
  sections: OUTLINE_GROUPS.map(([supportGroup, title]) => ({ supportGroup, title, lines: [] })) });

const suffix = (index: number): string => index < 26 ? String.fromCharCode(97 + index) : `a${suffix(index - 26)}`;

export function normalizeOutline(input: B.OutlineInput): B.OutlineInput {
  return { templateId: input.templateId ?? null, catalogVersion: input.catalogVersion ?? null,
    sections: OUTLINE_GROUPS.map(([supportGroup, title]) => ({ supportGroup, title,
      lines: (input.sections.find(s => s.supportGroup === supportGroup)?.lines ?? [])
        .filter(l => l.value.trim()).map((l, i) => ({ key: `${supportGroup}_${suffix(i)}`, label: l.label.trim(), value: l.value.trim() }))
    })).filter(s => s.lines.length) };
}

export function outlineError(input: B.OutlineInput): string | null {
  const sections = normalizeOutline(input).sections;
  const lines = sections.flatMap(s => s.lines);
  const raw = input.sections.flatMap(s => s.lines).filter(l => l.value.trim());
  if (!lines.length) return 'Hãy điền ít nhất một ý trong dàn ý.';
  if (sections.length > 8 || lines.length > 30) return 'Dàn ý chỉ được có tối đa 30 ý.';
  if (raw.some(l => l.label.length > 200 || l.value.length > 500)) return 'Mỗi nhãn tối đa 200 ký tự và mỗi ý tối đa 500 ký tự.';
  if (raw.reduce((n, l) => n + l.label.length + l.value.length, 0) > 6000) return 'Dàn ý chỉ được có tối đa 6000 ký tự.';
  return null;
}

export function insertOutlineDraft(snapshot: B.EditorSnapshot, text: string, cursor: number): B.EditorSnapshot {
  const at = Math.max(0, Math.min(snapshot.content.length, cursor));
  const before = snapshot.content.slice(0, at).trimEnd();
  const after = snapshot.content.slice(at).trimStart();
  return { ...snapshot, content: `${before ? `${before}\n\n` : ''}${text.trim()}${after ? `\n\n${after}` : ''}` };
}
