import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BlockedFavoritesNotice, CategoryRules } from '@/app/features/children/SafetyBlocks';
import { blockedFavorites, describeTopicChanges, groupChange } from '@/app/features/children/topicRules';
import type { ContentCategory } from '@/app/types/childProfile';

const cat = (id: number, displayName: string): ContentCategory =>
  ({ id, code: `C${id}`, displayName, group: 'Genre', isActive: true } as ContentCategory);
const genres = [cat(1, 'Động vật'), cat(6, 'Gia đình'), cat(9, 'Lịch sử')];

describe('topic rule buttons', () => {
  it('marks the chosen rule with a check or ban icon and says a second click clears it', () => {
    const html = renderToStaticMarkup(
      <CategoryRules cats={genres} rules={{ 1: 'Allowed', 9: 'Blocked' }} onChange={() => {}} />);
    const allowed = html.match(/<button[^>]*aria-pressed="true"[^>]*title="Đang cho phép[^"]*"[^>]*>(.*?)<\/button>/);
    expect(allowed?.[1]).toContain('lucide-check');
    expect(allowed?.[1]).toContain('Đã cho phép');
    expect(html).toContain('title="Đang cho phép Động vật. Bấm lại để bỏ chọn."');
    expect(html).toContain('title="Đang chặn Lịch sử. Bấm lại để bỏ chọn."');
    expect(html).toMatch(/aria-pressed="true"[^>]*title="Đang chặn[^"]*"[^>]*>.*?lucide-ban.*?Đã chặn/);
    // Chủ đề chưa chọn giữ chữ thường, không có dấu.
    expect(html).toContain('title="Cho phép Gia đình">Cho phép</button>');
  });
});

describe('group buttons', () => {
  it('fills the group when it is not complete, without asking', () => {
    expect(groupChange({ 1: 'Allowed' }, genres, 'Allowed', 'Thể loại')).toEqual({
      next: { 1: 'Allowed', 6: 'Allowed', 9: 'Allowed' }, confirm: null,
    });
  });

  it('asks before clearing a whole group that is already allowed', () => {
    const all = { 1: 'Allowed', 6: 'Allowed', 9: 'Allowed' } as const;
    expect(groupChange(all, genres, 'Allowed', 'Thể loại')).toEqual({
      next: { 1: undefined, 6: undefined, 9: undefined },
      confirm: 'Bỏ chọn "Cho phép" cho cả 3 chủ đề nhóm Thể loại? Nếu bé vẫn còn chủ đề khác được cho phép, truyện thuộc các chủ đề này sẽ không đọc được.',
    });
  });

  it('asks before unblocking a whole group', () => {
    const all = { 1: 'Blocked', 6: 'Blocked', 9: 'Blocked' } as const;
    expect(groupChange(all, genres, 'Blocked', 'Thể loại').confirm)
      .toBe('Bỏ chặn cả 3 chủ đề nhóm Thể loại? Truyện thuộc các chủ đề này sẽ không còn bị chặn.');
  });
});

describe('favorite topics that are blocked', () => {
  it('finds a favorite whose topic is blocked, ignoring case, spaces and matching the code too', () => {
    expect(blockedFavorites(genres, { 9: 'Blocked' }, ['Động vật', ' lịch sử ', 'c9', 'Khủng long'])).toEqual([' lịch sử ', 'c9']);
  });

  it('counts topics left unchosen as blocked once any topic is allowed, but keeps topics the parent typed', () => {
    expect(blockedFavorites(genres, { 1: 'Allowed' }, ['Động vật', 'Gia đình', 'Khủng long'])).toEqual(['Gia đình']);
  });

  it('reports nothing when there are no rules', () => {
    expect(blockedFavorites(genres, {}, ['Động vật', 'Lịch sử'])).toEqual([]);
  });

  it('shows the topics with a remove button, only a warning without one, and nothing without a conflict', () => {
    const html = renderToStaticMarkup(<BlockedFavoritesNotice topics={['Bắt nạt']} onRemove={() => {}} />);
    expect(html).toContain('Bắt nạt');
    expect(html).toContain('Bỏ khỏi sở thích');
    expect(renderToStaticMarkup(<BlockedFavoritesNotice topics={['Bắt nạt']} />)).not.toContain('<button');
    expect(renderToStaticMarkup(<BlockedFavoritesNotice topics={[]} onRemove={() => {}} />)).toBe('');
  });
});

describe('saved topic changes', () => {
  it('names what was allowed, blocked and cleared', () => {
    expect(describeTopicChanges(genres, { 1: 'Allowed', 9: 'Allowed' }, { 1: 'Allowed', 6: 'Allowed', 9: 'Blocked' }))
      .toBe('Vừa cho phép: Gia đình. Vừa chặn: Lịch sử.');
    expect(describeTopicChanges(genres, { 6: 'Allowed' }, {})).toBe('Vừa bỏ chọn: Gia đình.');
  });

  it('shortens a long list and says nothing when topics did not change', () => {
    const many = Array.from({ length: 7 }, (_, i) => cat(i + 1, `Chủ đề ${i + 1}`));
    const before = Object.fromEntries(many.map((c) => [c.id, 'Allowed' as const]));
    expect(describeTopicChanges(many, before, {}))
      .toBe('Vừa bỏ chọn: Chủ đề 1, Chủ đề 2, Chủ đề 3, Chủ đề 4 và 3 chủ đề khác.');
    expect(describeTopicChanges(many, before, { ...before })).toBeNull();
  });
});
