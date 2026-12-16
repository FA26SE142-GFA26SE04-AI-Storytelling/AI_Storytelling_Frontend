import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import OutlinePanel from '@/app/features/studio/OutlinePanel';
import { snapshotStage } from '@/app/features/story-workflow/generationSnapshot';
import type { OutlineProgressDto, OutlineVersionDto } from '@/app/types/aiStory';

const BASE_VERSION: OutlineVersionDto = {
  id: 10,
  versionNo: 1,
  editType: 'Initial',
  title: 'Chú Rùa Nhỏ',
  opening: 'Mở đầu',
  development: 'Diễn biến',
  ending: 'Kết thúc',
  isCurrent: true,
  editorUserId: null,
  outlineApprovedByUserId: null,
  outlineApprovedAt: null,
  createdAt: '2026-11-30T00:00:00Z',
};

describe('OutlinePanel & outline regeneration state', () => {
  it('renders Viết lại (còn 3) enabled when remaining=3 and disables it when remaining=0', () => {
    const enabledHtml = renderToStaticMarkup(
      <OutlinePanel
        storyId={1}
        version={BASE_VERSION}
        regeneration={{ used: 0, limit: 3, remaining: 3 }}
        editable
        visible
        onReveal={() => {}}
        onApproved={() => {}}
        onChanged={() => {}}
      />,
    );
    expect(enabledHtml).toContain('Viết lại (còn 3)');
    expect(enabledHtml).not.toMatch(/<button[^>]+disabled=""[^>]*>(?:(?!<\/button>)[\s\S])*Viết lại/);

    const exhaustedHtml = renderToStaticMarkup(
      <OutlinePanel
        storyId={1}
        version={BASE_VERSION}
        regeneration={{ used: 3, limit: 3, remaining: 0 }}
        editable
        visible
        onReveal={() => {}}
        onApproved={() => {}}
        onChanged={() => {}}
      />,
    );
    expect(exhaustedHtml).toContain('Viết lại (còn 0)');
    expect(exhaustedHtml).toMatch(/<button[^>]+disabled=""[^>]*>(?:(?!<\/button>)[\s\S])*Viết lại/);
  });

  it('reopened outline: asks for a change before approving and hides Viết lại', () => {
    const html = renderToStaticMarkup(
      <OutlinePanel storyId={1} version={{ ...BASE_VERSION, outlineApprovedAt: '2026-12-16T00:00:00Z' }} regeneration={{ used: 0, limit: 3, remaining: 3 }}
        editable reopened visible onReveal={() => {}} onApproved={() => {}} onChanged={() => {}} />,
    );
    expect(html).toContain('Phần dàn ý bạn đã sửa có nội dung chưa phù hợp với trẻ.');
    expect(html).not.toContain('Viết lại');
    expect(html).toMatch(/<button[^>]+disabled=""[^>]*>(?:(?!<\/button>)[\s\S])*Duyệt dàn ý và viết truyện/);
    expect(html).not.toMatch(/<textarea[^>]+disabled/);
  });

  it('displays background regeneration failure error via generationFailureMessage', () => {
    const failedHtml = renderToStaticMarkup(
      <OutlinePanel
        storyId={1}
        version={BASE_VERSION}
        regeneration={{ used: 0, limit: 3, remaining: 3 }}
        lastErrorCode="OUTLINE_GENERATION_FAILED"
        editable
        visible
        onReveal={() => {}}
        onApproved={() => {}}
        onChanged={() => {}}
      />,
    );
    expect(failedHtml).toContain('role="alert"');
    expect(failedHtml).toContain('Thử lại');
  });

  it('transitions snapshotStage immediately from outline to outline_wait on regenerate receipt', () => {
    const outlineReadyDto: OutlineProgressDto = {
      storyId: 1,
      childProfileId: 2,
      storyStatus: 'outline_review',
      currentVersion: BASE_VERSION,
      activeOperation: null,
      activeJobStatus: null,
      lastErrorCode: null,
      regeneration: { used: 0, limit: 3, remaining: 3 },
    };
    expect(snapshotStage({ outline: outlineReadyDto, generation: null }, false)).toBe('outline');

    const queuedReceipt: OutlineProgressDto = {
      ...outlineReadyDto,
      activeOperation: 'regenerate_outline',
      activeJobStatus: 'pending',
      regeneration: { used: 1, limit: 3, remaining: 2 },
    };
    expect(snapshotStage({ outline: queuedReceipt, generation: null }, false)).toBe('outline_wait');
  });
});
