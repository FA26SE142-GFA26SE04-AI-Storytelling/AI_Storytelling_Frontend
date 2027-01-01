import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CreatorDraft } from '@/app/types/creator';
import type { ModerationFindingDto } from '@/app/types/backendContracts';
import {
  CREATOR_SHELVES,
  creatorShelfOf,
  currentCreatorPublication,
  groupCreatorStories,
  resolveStoryDisplayState,
} from '@/app/features/staff/creatorStoryShelves';
import { CreatorModerationNotice, CreatorStoryCard, CreatorStoryDetailMeta } from '@/app/features/staff/CreatorMyStories';

const baseDraft = (over: Partial<CreatorDraft>): CreatorDraft => ({
  storyId: 44,
  authorUserId: 7,
  title: 'Mái Nhà Ấm Áp Sau Cơn Mưa',
  description: 'Mô tả truyện',
  language: 'vi',
  ageBand: '9-10',
  genre: 'Đời sống hằng ngày',
  experienceMode: 'reading',
  audienceRevision: 1,
  revisionToken: 'tok-1',
  selectedVersionId: 440,
  lastVersionNo: 4,
  coverImageUrl: null,
  createdAt: '2026-11-03T12:38:00Z',
  updatedAt: '2026-11-10T13:46:00Z',
  source: 'Ai',
  status: 'Ready',
  isPublished: false,
  reviewStatus: 'None',
  ...over,
});

describe('publication snapshot after reloading Creator stories', () => {
  const pending = {
    storyId: 44, versionId: 440, isPublished: false, reviewStatus: 'Pending',
    openItemId: 91, openItemType: 'PublicStoryReview', openItemStatus: 'Pending',
  };

  it.each([
    ['Approved', true, 'published'],
    ['Rejected', false, 'rejected'],
    ['ChangesRequested', false, 'changes_requested'],
  ] as const)('uses refreshed list when Moderator returns %s instead of the cached Pending snapshot', (reviewStatus, isPublished, shelfId) => {
    const oldList = [baseDraft({ reviewStatus: 'Pending' })];
    const snapshot = { list: oldList, revision: 0, data: pending };
    expect(currentCreatorPublication(snapshot, oldList, 44, 0)).toBe(pending);

    const refreshedList = [baseDraft({ reviewStatus, isPublished })];
    // Also rejects a late response belonging to the old list, before effect cleanup runs.
    const pub = currentCreatorPublication(snapshot, refreshedList, 44, 0);
    expect(pub).toBeNull();
    const story = resolveStoryDisplayState(refreshedList[0], pub);
    expect(groupCreatorStories([story])[0].id).toBe(shelfId);
    const html = renderToStaticMarkup(<CreatorStoryDetailMeta story={story} pub={pub} />);
    expect(html).not.toContain('Đang chờ Moderator duyệt');
    expect(html).toContain(isPublished ? 'Đã công khai' : 'Chưa công khai');
  });

  it('accepts a new snapshot for the refreshed list and ignores a different selection or revision', () => {
    const list = [baseDraft({ reviewStatus: 'Pending' })];
    const data = { ...pending, reviewStatus: 'Approved', isPublished: true, openItemId: null };
    const snapshot = { list, revision: 1, data };
    expect(currentCreatorPublication(snapshot, list, 44, 1)).toBe(data);
    expect(creatorShelfOf(resolveStoryDisplayState(list[0], data)).id).toBe('published');
    expect(currentCreatorPublication(snapshot, list, 45, 1)).toBeNull();
    expect(currentCreatorPublication(snapshot, list, 44, 2)).toBeNull();
    // If fetching /publication fails after reload, list state remains the source for rendering.
    expect(currentCreatorPublication(null, list, 44, 1)).toBeNull();
  });
});

describe('creatorStoryShelves (Kiểu A)', () => {
  it('đưa truyện Ready nhưng bị Moderator từ chối (ReviewStatus = Rejected) vào section riêng Bị từ chối thay vì Sẵn sàng', () => {
    const rejectedReady = baseDraft({ storyId: 44, status: 'Ready', isPublished: false, reviewStatus: 'Rejected' });
    const rejectedStory = baseDraft({ storyId: 45, status: 'Rejected', isPublished: false, reviewStatus: null });
    const shelfA = creatorShelfOf(rejectedReady);
    const shelfB = creatorShelfOf(rejectedStory);

    expect(shelfA.id).toBe('rejected');
    expect(shelfA.title).toBe('Bị từ chối');
    expect(shelfA.tone).toBe('flag');
    expect(shelfB.id).toBe('rejected');
  });

  it('phân loại đúng thứ tự và tách riêng tất cả trạng thái kiểm duyệt & soạn thảo theo Kiểu A', () => {
    const stories: CreatorDraft[] = [
      baseDraft({ storyId: 1, status: 'Ready', isPublished: true, reviewStatus: 'Approved', title: 'Đã công khai' }),
      baseDraft({ storyId: 2, status: 'Ready', isPublished: false, reviewStatus: 'ChangesRequested', title: 'Cần sửa' }),
      baseDraft({ storyId: 3, status: 'Ready', isPublished: false, reviewStatus: 'Pending', title: 'Đang chờ duyệt' }),
      baseDraft({ storyId: 4, status: 'Ready', isPublished: false, reviewStatus: 'None', title: 'Sẵn sàng gửi' }),
      baseDraft({ storyId: 5, status: 'Ready', isPublished: false, reviewStatus: 'Withdrawn', title: 'Đã rút yêu cầu' }),
      baseDraft({ storyId: 6, status: 'Ready', isPublished: false, reviewStatus: 'Approved', title: 'Đã gỡ công khai' }),
      baseDraft({ storyId: 7, status: 'MediaProcessing', isPublished: false, reviewStatus: 'None', title: 'Đang tạo media' }),
      baseDraft({ storyId: 8, status: 'Draft', isPublished: false, reviewStatus: null, title: 'Bản nháp' }),
      baseDraft({ storyId: 9, status: 'Ready', isPublished: false, reviewStatus: 'Rejected', title: 'Mái Nhà Ấm Áp Sau Cơn Mưa' }),
    ];

    const groups = groupCreatorStories(stories);
    expect(groups.map((g) => g.id)).toEqual([
      'published',
      'changes_requested',
      'pending_review',
      'revision_required',
      'ready',
      'review',
      'draft',
      'rejected',
    ]);
    expect(groups.find((g) => g.id === 'published')?.items.map((x) => x.storyId)).toEqual([1]);
    expect(groups.find((g) => g.id === 'changes_requested')?.items.map((x) => x.storyId)).toEqual([2]);
    expect(groups.find((g) => g.id === 'pending_review')?.items.map((x) => x.storyId)).toEqual([3]);
    expect(groups.find((g) => g.id === 'ready')?.items.map((x) => x.storyId)).toEqual([4, 5]);
    expect(groups.find((g) => g.id === 'revision_required')?.items.map((x) => x.storyId)).toEqual([6]);
    expect(groups.find((g) => g.id === 'review')?.items.map((x) => x.storyId)).toEqual([7]);
    expect(groups.find((g) => g.id === 'draft')?.items.map((x) => x.storyId)).toEqual([8]);
    expect(groups.find((g) => g.id === 'rejected')?.items.map((x) => x.storyId)).toEqual([9]);
  });

  it('giữ tương thích khi dữ liệu cũ thiếu isPublished / reviewStatus hoặc khi merge trạng thái publication mới nhất', () => {
    const legacyReady = baseDraft({ status: 'Ready', isPublished: undefined, reviewStatus: undefined });
    expect(creatorShelfOf(legacyReady).id).toBe('ready');

    const staleRejected = baseDraft({ storyId: 44, status: 'Ready', isPublished: false, reviewStatus: 'None' });
    const merged = resolveStoryDisplayState(staleRejected, {
      storyId: 44,
      versionId: 440,
      isPublished: false,
      reviewStatus: 'Rejected',
      openItemId: null,
      openItemType: null,
      openItemStatus: null,
    });
    expect(creatorShelfOf(merged).id).toBe('rejected');
  });

  it('thẻ truyện và chi tiết truyện bị từ chối hiển thị nhãn đỏ Bị từ chối, không hiển thị nhãn Sẵn sàng', () => {
    const rejected = baseDraft({ storyId: 44, status: 'Ready', isPublished: false, reviewStatus: 'Rejected' });
    const cardHtml = renderToStaticMarkup(
      <CreatorStoryCard story={rejected} selected={false} onPick={() => undefined} />,
    );
    expect(cardHtml).toContain('pill flag bk-badge');
    expect(cardHtml).toContain('Bị từ chối');
    expect(cardHtml).not.toContain('>Sẵn sàng<');

    const metaHtml = renderToStaticMarkup(
      <CreatorStoryDetailMeta story={rejected} pub={null} />,
    );
    expect(metaHtml).toContain('Bị từ chối');
    expect(metaHtml).toContain('Chưa công khai');
    expect(metaHtml).not.toContain('>Sẵn sàng<');
    expect(CREATOR_SHELVES.at(-1)?.id).toBe('rejected');
  });

  it('CreatorModerationNotice hiển thị rõ lý do gỡ, lý do từ chối, góp ý chỉnh sửa và phê duyệt', () => {
    const archivedHtml = renderToStaticMarkup(
      <CreatorModerationNotice
        story={baseDraft({ status: 'Rejected' })}
        pub={{
          storyId: 44, versionId: 440, isPublished: false, reviewStatus: 'Approved',
          openItemId: null, openItemType: null, openItemStatus: null,
          isArchived: true,
          archivedAt: '2026-12-01T16:04:00Z',
          archivedReason: 'Inappropriate',
          latestDecisionType: 'ContentReport',
          latestDecisionStatus: 'Archived',
          latestDecisionReason: 'Nội dung cảnh 2 không phù hợp độ tuổi',
          latestDecidedAt: '2026-12-01T16:04:00Z',
        }}
      />,
    );
    expect(archivedHtml).toContain('Truyện đã bị gỡ sau kiểm duyệt');
    expect(archivedHtml).toContain('Nội dung không phù hợp');
    expect(archivedHtml).toContain('Nội dung cảnh 2 không phù hợp độ tuổi');

    const approvedHtml = renderToStaticMarkup(
      <CreatorModerationNotice
        story={baseDraft({ isPublished: true, reviewStatus: 'Approved' })}
        pub={{
          storyId: 44, versionId: 440, isPublished: true, reviewStatus: 'Approved',
          openItemId: null, openItemType: null, openItemStatus: null,
          latestDecisionType: 'PublicStoryReview',
          latestDecisionStatus: 'Approved',
          latestDecisionReason: 'Truyện đạt chuẩn xuất bản',
          latestDecidedAt: '2026-12-01T16:44:00Z',
        }}
      />,
    );
    expect(approvedHtml).toContain('Truyện đã được phê duyệt công khai');
    expect(approvedHtml).toContain('Truyện đạt chuẩn xuất bản');

    const changesHtml = renderToStaticMarkup(
      <CreatorModerationNotice
        story={baseDraft({ reviewStatus: 'ChangesRequested' })}
        pub={{
          storyId: 44, versionId: 440, isPublished: false, reviewStatus: 'ChangesRequested',
          openItemId: null, openItemType: null, openItemStatus: null,
          latestDecisionType: 'PublicStoryReview',
          latestDecisionStatus: 'ChangesRequested',
          latestDecisionReason: 'Sửa lời thoại ngắn gọn hơn',
          reviewFeedback: JSON.stringify({ generalNote: 'Sửa lời thoại ngắn gọn hơn', parts: [{ partType: 'scene_text', note: 'Cảnh 1 hơi dài' }] }),
          latestDecidedAt: '2026-12-01T16:44:00Z',
        }}
      />,
    );
    expect(changesHtml).toContain('Cần sửa: 1 chỗ');
    expect(changesHtml).toContain('Sửa lời thoại ngắn gọn hơn');
    expect(changesHtml).toContain('Cảnh 1 hơi dài');
    // Từng góp ý được đánh số, kèm tổng số chỗ cần sửa.
    expect(changesHtml).toMatch(/<ol class="ce-todo"[^>]*><li>/);

    // Các loại vị trí mới của yêu cầu chỉnh sửa theo từng mục lỗi (tranh, giọng đọc, bìa) hiện bằng tên tiếng Việt, không lộ mã.
    const pointedHtml = renderToStaticMarkup(
      <CreatorModerationNotice
        story={baseDraft({ reviewStatus: 'ChangesRequested' })}
        pub={{
          storyId: 44, versionId: 440, isPublished: false, reviewStatus: 'ChangesRequested',
          openItemId: null, openItemType: null, openItemStatus: null,
          latestDecisionType: 'PublicStoryReview',
          latestDecisionStatus: 'ChangesRequested',
          reviewFeedback: JSON.stringify({ generalNote: 'Sửa nhiều chỗ', parts: [
            { partType: 'scene_image', note: 'Tranh cảnh 2 bị mờ' },
            { partType: 'scene_text', note: 'Câu mở đầu hơi dài', quote: 'Trời đổ cơn mưa rào.' },
            { partType: 'scene_audio', note: 'Giọng đọc rè' },
            { partType: 'cover', note: 'Bìa chưa đẹp' },
          ] }),
        }}
      />,
    );
    expect(pointedHtml).toContain('Tranh minh họa');
    expect(pointedHtml).toContain('Giọng đọc của cảnh');
    expect(pointedHtml).toContain('Trời đổ cơn mưa rào.');
    expect(pointedHtml).toContain('Ảnh bìa');
    expect(pointedHtml).not.toContain('scene_image');
    expect(pointedHtml).not.toContain('>cover<');
  });

  it('khung Cần sửa nói rõ cảnh nào, sửa gì, không lặp thông tin và gập lịch sử cũ', () => {
    const finding = (over: Partial<ModerationFindingDto>): ModerationFindingDto => ({
      storyVersionId: 440, id: 1, partType: 'scene_image', partId: 5, sceneIndex: 1, quote: null, snapshot: {}, note: 'Nhân vật không giống các cảnh khác',
      creatorResponse: null, creatorResponseText: null, respondedAt: null, verdict: null, verdictAt: null, previousFindingId: null, ...over });
    const decision = { itemId: 2, decisionType: 'PublicStoryReview', outcome: 'RequestEditAndResubmit', status: 'ChangesRequested', reason: 'Sửa lại tranh',
      violatedParts: ['illustration' as const], targetVersionNo: 1, decidedAt: '2026-12-31T09:38:00Z', decidedByName: 'Nguyễn Thị Lan' };
    const render = (findings: ModerationFindingDto[], removalHistory = [decision]) => renderToStaticMarkup(
      <CreatorModerationNotice story={baseDraft({ reviewStatus: 'ChangesRequested' })} findings={findings}
        pub={{ storyId: 44, versionId: 440, isPublished: false, reviewStatus: 'ChangesRequested', openItemId: null, openItemType: null, openItemStatus: null,
          latestDecisionType: 'PublicStoryReview', latestDecisionStatus: 'ChangesRequested', latestDecisionReason: 'Sửa lại tranh', latestDecidedAt: '2026-12-31T09:38:00Z',
          violatedParts: ['illustration'], targetVersionNo: 1, removalHistory,
          reviewFeedback: JSON.stringify({ generalNote: 'Sửa lại tranh', parts: [{ partType: 'scene_image', note: 'Nhân vật không giống các cảnh khác' }] }) }}>
        <button>Xem và phản hồi</button>
      </CreatorModerationNotice>);

    const html = render([finding({})]);
    expect(html).toContain('Cần sửa: 1 chỗ');
    expect(html).toContain('Cảnh 2 · Tranh của cảnh');
    expect(html.match(/Sửa lại tranh/g)).toHaveLength(1);
    expect(html).toContain('Nguyễn Thị Lan · Bản V1');
    expect(html).toContain('Xem và phản hồi');
    for (const extra of ['Phần vi phạm', 'Phần cần sửa', 'Phiên bản áp dụng', 'Lịch sử kiểm duyệt']) expect(html).not.toContain(extra);

    // Mục an toàn lên đầu và có nhãn riêng; mục đã xác nhận có dấu tích.
    const two = render([finding({ creatorResponse: 'Fixed' }), finding({ id: 2, partType: 'cover', sceneIndex: null, note: 'Bìa có dao', severity: 'Safety', safetyReasons: [] })],
      [decision, { ...decision, itemId: 1, decidedAt: '2026-12-01T09:00:00Z', decidedByName: 'Trần An' }]);
    expect(two.indexOf('Bìa có dao')).toBeLessThan(two.indexOf('Cảnh 2'));
    expect(two).toContain('An toàn');
    expect(two.match(/<li class="done"/g)).toHaveLength(1);
    expect(two).toContain('Lịch sử kiểm duyệt (2 lần)');
    expect(two).toContain('Nguyễn Thị Lan · Bản V1');
  });

  it('tách riêng truyện Đã gỡ & khóa (RemoveAndLock / isArchived) khỏi Bị từ chối và hiển thị phần vi phạm + timeline', () => {
    const lockedByOutcome = baseDraft({ storyId: 60, status: 'Rejected', reviewStatus: 'Rejected', moderationOutcome: 'RemoveAndLock', isLocked: true, violatedParts: ['cover', 'audio'], targetVersionNo: 4 });
    const selfRejected = baseDraft({ storyId: 61, status: 'Rejected', reviewStatus: null, isArchived: false });
    expect(creatorShelfOf(lockedByOutcome).id).toBe('removed_locked');
    expect(creatorShelfOf(selfRejected).id).toBe('rejected');

    const cardHtml = renderToStaticMarkup(<CreatorStoryCard story={lockedByOutcome} selected={false} onPick={() => undefined} />);
    expect(cardHtml).toContain('Đã gỡ &amp; khóa');

    const noticeHtml = renderToStaticMarkup(
      <CreatorModerationNotice
        story={lockedByOutcome}
        pub={{
          storyId: 60,
          versionId: 440,
          isPublished: false,
          reviewStatus: 'Rejected',
          openItemId: null,
          openItemType: null,
          openItemStatus: null,
          isArchived: true,
          isLocked: true,
          moderationOutcome: 'RemoveAndLock',
          violatedParts: ['cover', 'audio'],
          targetVersionId: 440,
          targetVersionNo: 4,
          latestDecisionReason: 'Ảnh bìa và giọng đọc không phù hợp',
          priorApprovals: [{ itemId: 1, versionId: 430, versionNo: 3, approvedAt: '2026-11-01T10:00:00Z' }],
          removalHistory: [{ itemId: 2, decisionType: 'ContentReport', outcome: 'RemoveAndLock', status: 'Archived', reason: 'Ảnh bìa và giọng đọc không phù hợp', violatedParts: ['cover', 'audio'], targetVersionNo: 4, decidedAt: '2026-11-12T10:00:00Z' }],
        }}
      />,
    );
    expect(noticeHtml).toContain('Đã khóa');
    expect(noticeHtml).toContain('Phiên bản áp dụng: <b>V4</b>');
    expect(noticeHtml).toContain('Ảnh bìa');
    expect(noticeHtml).toContain('Giọng đọc');
    // Khung nhắc chỉ hiện sẵn mốc mới nhất (lần gỡ V4); lần duyệt V3 nằm sau nút Xem thêm.
    expect(noticeHtml).toContain('Báo cáo nội dung · Phiên bản V4');
    expect(noticeHtml).toContain('Xem thêm 1 mốc cũ hơn');
    expect(noticeHtml).not.toContain('Phê duyệt công khai');
  });

  it('loại bỏ truyện đang ở trong thùng rác khỏi mọi kệ hoạt động', () => {
    const active = baseDraft({ storyId: 70, status: 'Draft', title: 'Bản nháp hoạt động' });
    const trashedByDate = baseDraft({ storyId: 71, status: 'Draft', trashedAt: '2026-12-01T00:00:00Z', title: 'Bản nháp trong thùng rác' });
    const trashedLocked = baseDraft({ storyId: 72, status: 'Rejected', isArchived: true, isLocked: true, isTrashed: true, title: 'Truyện khóa trong thùng rác' });

    const groups = groupCreatorStories([active, trashedByDate, trashedLocked]);
    expect(groups.map((g) => g.id)).toEqual(['draft']);
    expect(groups[0].items.map((x) => x.storyId)).toEqual([70]);
  });

  it('có kệ Đã gỡ & khóa, vì truyện bị gỡ không qua báo cáo thì không hiện ở trang Báo cáo', () => {
    const locked = baseDraft({ storyId: 80, status: 'Rejected', moderationOutcome: 'RemoveAndLock', isLocked: true });
    const draft = baseDraft({ storyId: 81, status: 'Draft' });
    expect(groupCreatorStories([locked, draft]).map((g) => g.id)).toEqual(['draft', 'removed_locked']);
  });
});
