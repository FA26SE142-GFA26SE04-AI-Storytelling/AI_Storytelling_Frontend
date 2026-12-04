import type { StorySafetyWarningDto } from '@/app/types/aiStory';
import { formatFlagReason } from '@/app/features/staff/moderationFlagDisplay';
import type { StoryParagraph, StorySelection } from './storySelection';

export interface SafetyHighlightRange {
  start: number;
  endExclusive: number;
  reasons: string[];
}

export interface ParagraphSegment {
  text: string;
  picked: boolean;
  warningReasons: string[];
}

/** Lọc các cảnh báo có khoảng vị trí hợp lệ nằm trong nội dung truyện. */
export function safetyHighlightRanges(
  content: string,
  warnings?: readonly StorySafetyWarningDto[] | null,
): SafetyHighlightRange[] {
  if (!content || !warnings?.length) return [];
  const ranges: SafetyHighlightRange[] = [];
  for (const w of warnings) {
    const start = w.startOffset;
    const end = w.endOffset;
    if (
      start == null || end == null
      || !Number.isInteger(start) || !Number.isInteger(end)
      || start < 0 || end <= start || end > content.length
    ) continue;
    const reason = w.reason?.trim()
      ? formatFlagReason(w.reason)
      : 'Bạn hãy đọc kỹ đoạn này để chắc chắn phù hợp với bé.';
    ranges.push({ start, endExclusive: end, reasons: [reason] });
  }
  return ranges;
}

/** Tách một đoạn văn thành các lát cắt không chồng lấn theo vùng chọn sửa và các cảnh báo an toàn. */
export function splitParagraphHighlights(
  paragraph: StoryParagraph,
  selection: StorySelection | null,
  ranges: readonly SafetyHighlightRange[],
): ParagraphSegment[] {
  const pEnd = paragraph.start + paragraph.text.length;
  const bounds = new Set<number>([0, paragraph.text.length]);

  let selFrom = -1;
  let selTo = -1;
  if (selection) {
    const from = Math.max(selection.start, paragraph.start) - paragraph.start;
    const to = Math.min(selection.endExclusive, pEnd) - paragraph.start;
    if (to > from) {
      selFrom = from;
      selTo = to;
      bounds.add(from);
      bounds.add(to);
    }
  }

  const localWarnings: { from: number; to: number; reasons: string[] }[] = [];
  for (const r of ranges) {
    const from = Math.max(r.start, paragraph.start) - paragraph.start;
    const to = Math.min(r.endExclusive, pEnd) - paragraph.start;
    if (to > from) {
      localWarnings.push({ from, to, reasons: r.reasons });
      bounds.add(from);
      bounds.add(to);
    }
  }

  const sorted = [...bounds].sort((a, b) => a - b);
  const segments: ParagraphSegment[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (b <= a) continue;
    const picked = selTo > selFrom && a >= selFrom && b <= selTo;
    const warningReasons: string[] = [];
    for (const w of localWarnings) {
      if (a >= w.from && b <= w.to) {
        for (const reason of w.reasons) {
          if (!warningReasons.includes(reason)) warningReasons.push(reason);
        }
      }
    }
    segments.push({ text: paragraph.text.slice(a, b), picked, warningReasons });
  }
  return segments;
}
