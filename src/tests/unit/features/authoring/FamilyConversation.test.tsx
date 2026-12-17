import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PartPicker } from '@/app/features/authoring/PackageReselectForm';
import FamilyConversationSection from '@/app/features/authoring/FamilyConversationSection';
import { manualConversationVisible, nextManualProgress, ParentManualConversation } from '@/app/features/authoring/ParentManualMedia';
import type { MediaProgressDto } from '@/app/types/aiStory';

const parts = { vocabulary: true, quiz: true, listening: false, images: true, narration: false, conversation: false };

describe('Hội thoại với người kể (gói gia đình)', () => {
  it('ô Hội thoại bị khoá khi chưa chọn Giọng đọc', () => {
    const html = renderToStaticMarkup(<PartPicker value={parts} onChange={() => {}} />);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Hội thoại với người kể<\/button>/);
  });

  it('ô Hội thoại mở khi đã có Giọng đọc', () => {
    const html = renderToStaticMarkup(<PartPicker value={{ ...parts, narration: true }} onChange={() => {}} />);
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Hội thoại với người kể<\/button>/);
  });

  it('mục hội thoại có tiêu đề và lời giải thích cho phụ huynh', () => {
    const html = renderToStaticMarkup(<FamilyConversationSection storyId={7} disabled={false} />);
    expect(html).toContain('Hội thoại với người kể');
    expect(html).toContain('Bạn nghe thử và xác nhận một lần cho truyện này.');
  });
});

describe('Hội thoại với người kể (truyện thủ công cho một bé)', () => {
  it('chưa xác nhận media thì chưa hiện mục hội thoại', () => {
    expect(renderToStaticMarkup(<ParentManualConversation storyId={7} ready={false} disabled={false} />)).toBe('');
  });

  it('đã xác nhận media thì hiện mục hội thoại', () => {
    const html = renderToStaticMarkup(<ParentManualConversation storyId={7} ready disabled={false} />);
    expect(html).toContain('Hội thoại với người kể');
    expect(html).toContain('Bạn nghe thử và xác nhận trước khi giao truyện cho bé.');
  });

  it('chỉ hiện mục hội thoại khi bật, media đã Ready và máy chủ cho phép tạo hội thoại', () => {
    const base = { isReady: true, storytellingAvailable: true } as MediaProgressDto;
    expect(manualConversationVisible(true, null)).toBe(false);
    expect(manualConversationVisible(true, { ...base, storytellingAvailable: false })).toBe(false);
    expect(manualConversationVisible(true, base)).toBe(true);
    expect(manualConversationVisible(true, { ...base, isReady: false })).toBe(false);
    expect(manualConversationVisible(false, base)).toBe(false);
  });
});

describe('Tiến độ media khi bấm Tải lại', () => {
  const ready = { isReady: true, storytellingAvailable: true } as MediaProgressDto;
  it('tiến độ tạm rỗng thì giữ bản cũ để thẻ hội thoại không biến mất', () => {
    expect(nextManualProgress(ready, null)).toBe(ready);
  });
  it('có tiến độ mới thì dùng bản mới', () => {
    const fresh = { isReady: false, storytellingAvailable: true } as MediaProgressDto;
    expect(nextManualProgress(ready, fresh)).toBe(fresh);
  });
});
