import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CategoryRules, FavoriteConflictsNotice } from '@/app/features/children/SafetyBlocks';
import { allowTopics, clearAllowed, describeTopicChanges, favoriteConflicts, groupChange, NO_CONFLICTS, type FavoriteConflicts, type TopicRules } from '@/app/features/children/topicRules';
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

describe('favorite topics the child cannot read', () => {
  const warning = { ...cat(20, 'Bắt nạt'), group: 'SafetyWarning' } as ContentCategory;

  it('finds a favorite whose topic is blocked, ignoring case, spaces and matching the code too', () => {
    expect(favoriteConflicts(genres, { 9: 'Blocked' }, ['Động vật', ' lịch sử ', 'c9', 'Khủng long']))
      .toEqual({ blocked: [' lịch sử ', 'c9'], unchosen: [], allowable: [] });
  });

  it('separates topics left unchosen from blocked ones once any topic is allowed, and keeps topics the parent typed', () => {
    expect(favoriteConflicts(genres, { 1: 'Allowed', 9: 'Blocked' }, ['Động vật', 'Gia đình', 'Lịch sử', 'Khủng long']))
      .toEqual({ blocked: ['Lịch sử'], unchosen: ['Gia đình'], allowable: [6] });
  });

  it('never offers to allow a safety warning topic in one click', () => {
    expect(favoriteConflicts([...genres, warning], { 1: 'Allowed' }, ['Gia đình', 'Bắt nạt']))
      .toEqual({ blocked: [], unchosen: ['Gia đình', 'Bắt nạt'], allowable: [6] });
  });

  it('reports nothing when there are no rules', () => {
    expect(favoriteConflicts(genres, {}, ['Động vật', 'Lịch sử'])).toEqual(NO_CONFLICTS);
  });

  it('allowing the unchosen topics clears the conflict and leaves other rules alone', () => {
    const next = allowTopics({ 1: 'Allowed', 9: 'Blocked' }, [6]);
    expect(next).toEqual({ 1: 'Allowed', 6: 'Allowed', 9: 'Blocked' });
    expect(favoriteConflicts(genres, next, ['Gia đình'])).toEqual(NO_CONFLICTS);
  });

  it('offers to allow only unchosen topics, never blocked ones', () => {
    const show = (conflicts: Partial<FavoriteConflicts>, canAllow = true) => renderToStaticMarkup(
      <FavoriteConflictsNotice conflicts={{ ...NO_CONFLICTS, ...conflicts }} onRemove={() => {}} onAllow={canAllow ? () => {} : undefined} />);
    const unchosen = show({ unchosen: ['Gia đình'], allowable: [6] });
    expect(unchosen).toContain('chưa đọc được');
    expect(unchosen).toContain('Cho phép 1 chủ đề này');
    expect(unchosen).toContain('Bỏ khỏi sở thích');
    expect(show({ unchosen: ['Gia đình'], allowable: [6] }, false)).not.toContain('Cho phép 1 chủ đề này');
    const blocked = show({ blocked: ['Bắt nạt'] });
    expect(blocked).toContain('phần An toàn đã Chặn');
    expect(blocked).not.toMatch(/<button[^>]*>Cho phép/);
    expect(show({ unchosen: ['Bắt nạt'] })).toContain('cho phép từng cái');
    expect(show({})).toBe('');
  });

  it('shows no buttons to someone who can only view', () => {
    expect(renderToStaticMarkup(<FavoriteConflictsNotice conflicts={{ blocked: ['A'], unchosen: ['B'], allowable: [6] }} />)).not.toContain('<button');
  });
});

describe('topics left unchosen while only some are allowed', () => {
  const show = (rules: TopicRules, disabled = false) => renderToStaticMarkup(<CategoryRules cats={genres} rules={rules} onChange={() => {}} disabled={disabled} />);

  it('says on each unchosen topic that the child cannot read it', () => {
    expect(show({ 1: 'Allowed', 9: 'Blocked' }).match(/Bé không đọc được/g)).toHaveLength(1);
    expect(show({ 9: 'Blocked' })).not.toContain('Bé không đọc được');
  });

  it('offers to clear every allowed topic, only when some are allowed and the viewer can edit', () => {
    expect(show({ 1: 'Allowed' })).toContain('Bỏ hết Cho phép');
    expect(show({ 9: 'Blocked' })).not.toContain('Bỏ hết Cho phép');
    expect(show({ 1: 'Allowed' }, true)).not.toContain('Bỏ hết Cho phép');
  });

  it('keeps blocked topics when clearing and names safety warnings that would open up', () => {
    const warnings = [{ ...cat(20, 'Bắt nạt'), group: 'SafetyWarning' }, { ...cat(21, 'Bạo lực'), group: 'SafetyWarning' }] as ContentCategory[];
    expect(clearAllowed([...genres, ...warnings], { 1: 'Allowed', 9: 'Blocked', 21: 'Blocked' })).toEqual({
      next: { 9: 'Blocked', 21: 'Blocked' },
      confirm: 'Bỏ hết Cho phép? Bé sẽ đọc được mọi chủ đề, trừ 2 chủ đề đã Chặn. Trong đó có chủ đề cảnh báo an toàn chưa chặn: Bắt nạt.',
    });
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
