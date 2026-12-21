import { describe, expect, it } from 'vitest';
import { vocabRanges } from '@/app/features/kid/ChildReaderCaption';

describe('vocabRanges', () => {
  const text = 'Tổn thất lớn. Không ai chịu tổn thất trong trận Bạch Đằng.';

  it('chỉ đánh dấu lần xuất hiện đầu tiên khi không có sourceQuote', () => {
    const r = vocabRanges(text, [{ id: 1, term: 'tổn thất' }]);
    expect(r).toEqual([{ start: 0, end: 8, id: 1 }]);
    expect(text.slice(r[0].start, r[0].end)).toBe('Tổn thất');
  });

  it('ưu tiên đánh dấu đúng vị trí trong sourceQuote', () => {
    const r = vocabRanges(text, [{ id: 1, term: 'tổn thất', sourceQuote: 'Không ai chịu tổn thất trong trận Bạch Đằng.' }]);
    expect(r.map((x) => text.slice(x.start, x.end))).toEqual(['tổn thất']);
    expect(r[0].start).toBe(text.indexOf('tổn thất'));
  });

  it('chỉ khớp nguyên từ và ưu tiên từ dài, không chồng nhau', () => {
    const r = vocabRanges('Bạch Đằng, sông Đằng', [{ id: 1, term: 'Đằng' }, { id: 2, term: 'Bạch Đằng' }, { id: 3, term: 'ông' }]);
    expect(r).toEqual([{ start: 0, end: 9, id: 2 }, { start: 16, end: 20, id: 1 }]);
  });

  it('chuẩn hóa NFC/NFD tiếng Việt và trả về đúng vị trí trong chuỗi gốc', () => {
    const nfd = 'Mùa thu to\u0302\u0309n tha\u0302\u0301t lá vàng.'.normalize('NFD');
    const r = vocabRanges(nfd, [{ id: 7, term: 'tổn thất'.normalize('NFC') }]);
    expect(r).toHaveLength(1);
    expect(nfd.slice(r[0].start, r[0].end).normalize('NFC')).toBe('tổn thất'.normalize('NFC'));
  });

  it('bỏ qua từ rỗng', () => {
    expect(vocabRanges(text, [{ id: 1, term: '  ' }])).toEqual([]);
  });
});
