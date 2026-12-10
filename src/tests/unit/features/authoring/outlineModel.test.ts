import { describe, expect, it } from 'vitest';
import { emptyOutline, insertOutlineDraft, normalizeOutline, outlineError } from '@/app/features/authoring/outlineModel';

describe('parent outline', () => {
  it('drops empty lines and assigns backend-safe stable keys', () => {
    const input = emptyOutline();
    input.sections[0].lines = [{ key: '', label: 'Nhân vật', value: 'Bé Na' }, { key: '', label: '', value: '  ' }];
    expect(normalizeOutline(input).sections).toEqual([{ supportGroup: 'starting_point', title: 'Điểm xuất phát', lines: [{ key: 'starting_point_a', label: 'Nhân vật', value: 'Bé Na' }] }]);
  });
  it('enforces limits before sending', () => {
    const input = emptyOutline();
    expect(outlineError(input)).toBeTruthy();
    input.sections[0].lines = [{ key: '', label: '', value: 'a'.repeat(501) }];
    expect(outlineError(input)).toContain('500');
  });
  it('inserts at the saved cursor with paragraph spacing', () => {
    expect(insertOutlineDraft({ title: 'Truyện', content: 'Đầu.Cuối.' }, 'Giữa.', 4).content).toBe('Đầu.\n\nGiữa.\n\nCuối.');
  });
});
