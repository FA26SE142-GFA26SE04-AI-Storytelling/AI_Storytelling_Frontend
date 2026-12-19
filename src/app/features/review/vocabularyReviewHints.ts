export const MAX_CHILD_DEF_WORDS = 20;
export const MAX_CHILD_DEF_CHARS = 120;

export function countDefinitionWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
}

export type VocabularyDefinitionHint = {
  wordCount: number;
  charCount: number;
  tooLong: boolean;
  message: string;
};

export function vocabularyDefinitionHint(definition: string): VocabularyDefinitionHint | null {
  const trimmed = definition.trim();
  if (!trimmed) return null;
  const wordCount = countDefinitionWords(trimmed);
  const charCount = trimmed.length;
  const tooLong = wordCount > MAX_CHILD_DEF_WORDS || charCount > MAX_CHILD_DEF_CHARS;
  const message = tooLong
    ? `Giải nghĩa hơi dài (${wordCount} từ) — nên gọn trong 1 câu ngắn (≤ ${MAX_CHILD_DEF_WORDS} từ) để bé dễ hiểu.`
    : `${wordCount} từ · nên ≤ ${MAX_CHILD_DEF_WORDS} từ, 1 câu ngắn dễ hiểu cho bé.`;
  return { wordCount, charCount, tooLong, message };
}

const isWordChar = (ch: string | undefined) => !!ch && /[\p{L}\p{N}]/u.test(ch);

function normalizeForSearch(text: string): { lower: string; starts: number[]; ends: number[] } {
  const nfc = text.normalize('NFC');
  if (nfc === text) {
    const lower = text.toLowerCase();
    if (lower.length === text.length) {
      const starts = new Array<number>(text.length);
      const ends = new Array<number>(text.length);
      for (let i = 0; i < text.length; i++) { starts[i] = i; ends[i] = i + 1; }
      return { lower, starts, ends };
    }
  }
  const starts: number[] = [];
  const ends: number[] = [];
  let lower = '';
  let i = 0;
  while (i < text.length) {
    const cp = text.codePointAt(i)!;
    let end = i + (cp > 0xffff ? 2 : 1);
    while (end < text.length) {
      const nextCp = text.codePointAt(end)!;
      if (!/\p{M}/u.test(String.fromCodePoint(nextCp))) break;
      end += nextCp > 0xffff ? 2 : 1;
    }
    const piece = text.slice(i, end).normalize('NFC').toLowerCase();
    lower += piece;
    for (let k = 0; k < piece.length; k++) { starts.push(i); ends.push(end); }
    i = end;
  }
  return { lower, starts, ends };
}

export function splitQuoteByTerm(quote: string, term: string): { before: string; match: string; after: string } | null {
  const cleanTerm = term.trim().normalize('NFC').toLowerCase();
  if (!quote || !cleanTerm) return null;
  const { lower, starts, ends } = normalizeForSearch(quote);

  for (let at = lower.indexOf(cleanTerm); at >= 0; at = lower.indexOf(cleanTerm, at + 1)) {
    const end = at + cleanTerm.length;
    if (isWordChar(lower[at - 1]) || isWordChar(lower[end])) continue;
    const origStart = starts[at];
    const origEnd = ends[end - 1];
    return {
      before: quote.slice(0, origStart),
      match: quote.slice(origStart, origEnd),
      after: quote.slice(origEnd),
    };
  }

  const fallback = lower.indexOf(cleanTerm);
  if (fallback >= 0) {
    const origStart = starts[fallback];
    const origEnd = ends[fallback + cleanTerm.length - 1];
    return {
      before: quote.slice(0, origStart),
      match: quote.slice(origStart, origEnd),
      after: quote.slice(origEnd),
    };
  }
  return null;
}

export function findContextExcerpt(content: string, term: string): string | null {
  const cleanTerm = term.trim();
  if (!content || !cleanTerm) return null;
  const split = splitQuoteByTerm(content, cleanTerm);
  if (!split) return null;

  const matchStart = split.before.length;
  const matchEnd = matchStart + split.match.length;
  const isSentenceBoundary = (ch: string) => ch === '.' || ch === '!' || ch === '?' || ch === '\n';

  let start = matchStart;
  while (start > 0 && !isSentenceBoundary(content[start - 1])) start--;
  while (start < matchStart && /\s/.test(content[start])) start++;

  let end = matchEnd;
  while (end < content.length && !isSentenceBoundary(content[end])) end++;
  if (end < content.length && content[end] !== '\n') end++;

  let excerpt = content.slice(start, end).trim();
  if (excerpt.length <= 160) return excerpt;

  const localStart = matchStart - start;
  const localEnd = matchEnd - start;
  const windowStart = Math.max(0, localStart - 60);
  const windowEnd = Math.min(excerpt.length, localEnd + 80);
  excerpt = excerpt.slice(windowStart, windowEnd).trim();
  if (windowStart > 0) excerpt = `…${excerpt}`;
  if (windowEnd < end - start) excerpt = `${excerpt}…`;
  return excerpt;
}
