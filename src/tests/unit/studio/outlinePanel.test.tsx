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
  it('shows editable characters/setting and blocks approval until the outline is refreshed', () => {
    const elements = { characters: ['Mít – cậu bé tò mò', 'Na – cô bé chăm chỉ'], setting: 'Sân trường', edited: true, needsOutlineRefresh: true, minimumCharacters: 2 };
    const html = renderToStaticMarkup(
      <OutlinePanel storyId={1} version={BASE_VERSION} regeneration={{ used: 0, limit: 3, remaining: 3 }} storyElements={elements}
        editable visible onReveal={() => {}} onApproved={() => {}} onChanged={() => {}} />,
    );
    expect(html).toContain('Nhân vật và bối cảnh (đã sửa)');
    expect(html).toContain('Mít – cậu bé tò mò');
    expect(html).toContain('value="Sân trường"');
    expect(html).toContain('Nhân vật (ít nhất 2)');
    expect(html).toContain('Hãy bấm Viết lại hoặc sửa dàn ý');

    const fresh = renderToStaticMarkup(
      <OutlinePanel storyId={1} version={BASE_VERSION} storyElements={{ ...elements, needsOutlineRefresh: false }}
        editable visible onReveal={() => {}} onApproved={() => {}} onChanged={() => {}} />,
    );
    expect(fresh).not.toContain('Hãy bấm Viết lại hoặc sửa dàn ý');
  });

  it('xếp thành hai khung: dàn ý một bên; đối chiếu, nhân vật và lịch sử một bên', () => {
    const html = renderToStaticMarkup(
      <OutlinePanel storyId={1} version={{ ...BASE_VERSION, lesson: 'Biết chia sẻ' }} regeneration={{ used: 0, limit: 3, remaining: 3 }}
        storyElements={{ characters: ['Rùa Nhỏ'], setting: 'Bờ ao', edited: false, needsOutlineRefresh: false, minimumCharacters: 0 }}
        editable visible onReveal={() => {}} onApproved={() => {}} onChanged={() => {}} />,
    );
    const [main, side, ...rest] = html.split('<section').slice(1);
    expect(rest).toHaveLength(0);
    for (const label of ['Tiêu đề', 'Mở đầu', 'Diễn biến', 'Kết thúc']) expect(main).toContain(label);
    for (const label of ['Bám sát yêu cầu của bạn', 'Bài học của truyện', 'Nhân vật và bối cảnh', 'Lịch sử dàn ý', 'Giữ tên truyện', 'Viết lại (còn 3)']) {
      expect(side).toContain(label);
      expect(main).not.toContain(label);
    }
  });

  it('shows the lesson next to the outline and hides it when the backend does not send one', () => {
    const render = (lesson?: string | null) => renderToStaticMarkup(
      <OutlinePanel storyId={1} version={{ ...BASE_VERSION, lesson }} editable visible onReveal={() => {}} onApproved={() => {}} onChanged={() => {}} />,
    );
    expect(render('Biết chia sẻ với bạn.')).toContain('Bài học của truyện');
    // Dàn ý cũ (null): hiện ô trống, không chặn duyệt.
    expect(render(null)).toContain('Bài học của truyện');
    expect(render(null)).not.toContain('Bài học không được để trống');
    expect(render(undefined)).not.toContain('Bài học của truyện');
  });

  it('locks saving and rewriting the outline while character edits are unsaved', () => {
    // Tên còn khoảng trắng thừa nên ô nhập khác bản trên máy chủ, tương đương người dùng đang sửa dở.
    const render = (characters: string[]) => renderToStaticMarkup(
      <OutlinePanel storyId={1} version={BASE_VERSION} regeneration={{ used: 0, limit: 3, remaining: 3 }}
        storyElements={{ characters, setting: 'Sân trường', edited: true, needsOutlineRefresh: false, minimumCharacters: 2 }}
        editable visible onReveal={() => {}} onApproved={() => {}} onChanged={() => {}} />,
    );
    const disabled = (html: string, label: string) =>
      html.split('<button').some((button) => button.includes(label) && /^[^>]*disabled=""/.test(button));

    const unsaved = render(['Mít ', 'Na']);
    expect(unsaved).toContain('Hãy lưu nhân vật và bối cảnh trước khi lưu');
    expect(disabled(unsaved, 'Lưu chỉnh sửa')).toBe(true);
    expect(disabled(unsaved, 'Viết lại (còn 3)')).toBe(true);

    const saved = render(['Mít', 'Na']);
    expect(saved).not.toContain('Hãy lưu nhân vật và bối cảnh trước khi lưu');
    expect(disabled(saved, 'Lưu chỉnh sửa')).toBe(false);
    expect(disabled(saved, 'Viết lại (còn 3)')).toBe(false);
  });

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
