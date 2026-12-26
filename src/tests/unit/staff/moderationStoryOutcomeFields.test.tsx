import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ModerationStoryOutcomeFields, {
  VIOLATED_PART_OPTIONS,
  moderationOutcomeLabel,
  toggleViolatedPart,
  validateModerationStoryOutcome,
  violatedPartLabel,
} from '@/app/features/staff/ModerationStoryOutcomeFields';
import CreatorModerationTimeline from '@/app/features/staff/CreatorModerationTimeline';
import RemovalReasonDialog from '@/app/features/staff/RemovalReasonDialog';

describe('Wave 1 ModerationStoryOutcomeFields & RemovalReasonDialog', () => {
  it('toggles violated parts and validates required fields cleanly', () => {
    expect(VIOLATED_PART_OPTIONS.map((p) => p.value)).toEqual([
      'input',
      'content',
      'cover',
      'illustration',
      'audio',
    ]);
    expect(violatedPartLabel('cover')).toBe('Ảnh bìa');
    expect(moderationOutcomeLabel('RequestEditAndResubmit')).toBe('Yêu cầu chỉnh sửa & gửi lại');
    expect(moderationOutcomeLabel('RemoveAndLock')).toBe('Gỡ & khóa truyện');

    let parts = toggleViolatedPart([], 'cover');
    expect(parts).toEqual(['cover']);
    parts = toggleViolatedPart(parts, 'audio');
    expect(parts).toEqual(['cover', 'audio']);
    parts = toggleViolatedPart(parts, 'cover');
    expect(parts).toEqual(['audio']);

    expect(validateModerationStoryOutcome({ violatedParts: [], reason: 'Lý do hợp lệ' })).toContain('ít nhất một phần vi phạm');
    expect(validateModerationStoryOutcome({ violatedParts: ['content'], reason: '   ' })).toContain('nhập lý do');
    expect(validateModerationStoryOutcome({ violatedParts: ['content'], reason: 'x'.repeat(1001) })).toContain('1.000');
    expect(validateModerationStoryOutcome({ violatedParts: ['content', 'cover'], reason: 'Cần sửa ảnh bìa' })).toBeNull();
  });

  it('renders outcome options, violated part checkboxes, target version, and archiveReason only for RemoveAndLock', () => {
    const editHtml = renderToStaticMarkup(
      <ModerationStoryOutcomeFields
        outcome="RequestEditAndResubmit"
        onOutcomeChange={vi.fn()}
        showArchiveReason
        violatedParts={['cover', 'illustration']}
        onViolatedPartsChange={vi.fn()}
        versionOptions={[{ versionId: 401, versionNo: 3 }]}
        targetVersionId={401}
        onTargetVersionIdChange={vi.fn()}
        archiveReason="Copyright"
        onArchiveReasonChange={vi.fn()}
        reason="Ảnh bìa chưa khớp truyện"
        onReasonChange={vi.fn()}
      />,
    );
    expect(editHtml).toContain('Yêu cầu chỉnh sửa &amp; gửi lại');
    expect(editHtml).toContain('Gỡ &amp; khóa truyện');
    expect(editHtml).toContain('Đầu vào / ý tưởng');
    expect(editHtml).toContain('Nội dung &amp; học liệu');
    expect(editHtml).toContain('Ảnh bìa');
    expect(editHtml).toContain('Tranh minh họa');
    expect(editHtml).toContain('Giọng đọc');
    expect(editHtml).toContain('Phiên bản V3');
    expect(editHtml).not.toContain('Phân loại lý do gỡ &amp; khóa');

    const lockHtml = renderToStaticMarkup(
      <ModerationStoryOutcomeFields
        outcome="RemoveAndLock"
        onOutcomeChange={vi.fn()}
        showArchiveReason
        violatedParts={['input']}
        onViolatedPartsChange={vi.fn()}
        versionOptions={[
          { versionId: 400, versionNo: 2 },
          { versionId: 401, versionNo: 3 },
        ]}
        targetVersionId={401}
        onTargetVersionIdChange={vi.fn()}
        archiveReason="SafetyConcern"
        onArchiveReasonChange={vi.fn()}
        reason="Vi phạm an toàn nghiêm trọng"
        onReasonChange={vi.fn()}
      />,
    );
    expect(lockHtml).toContain('Phân loại lý do gỡ &amp; khóa');
    expect(lockHtml).toContain('Phiên bản V3');
  });

  it('thu gọn lịch sử dài: hộp chi tiết hiện 3 mốc mới nhất, khung nhắc sửa hiện 1 mốc', () => {
    const priorApprovals = [1, 2, 3, 4, 5].map((n) => ({ itemId: n, versionId: n, versionNo: n, approvedAt: `2026-11-0${n}T10:00:00Z` }));
    const shown = (compact: boolean, count = 5) => {
      const html = renderToStaticMarkup(<CreatorModerationTimeline priorApprovals={priorApprovals.slice(0, count)} compact={compact} />);
      return { versions: [...html.matchAll(/Phiên bản V(\d)/g)].map((m) => m[1]).join(), more: html.match(/Xem thêm \d+ mốc cũ hơn/)?.[0] };
    };
    expect(shown(false)).toEqual({ versions: '5,4,3', more: 'Xem thêm 2 mốc cũ hơn' });
    expect(shown(true)).toEqual({ versions: '5', more: 'Xem thêm 4 mốc cũ hơn' });
    expect(shown(false, 3)).toEqual({ versions: '3,2,1', more: undefined });
  });

  it('renders CreatorModerationTimeline and RemovalReasonDialog explaining prior approval before later removal', () => {
    const timelineHtml = renderToStaticMarkup(
      <CreatorModerationTimeline
        priorApprovals={[
          { itemId: 11, versionId: 100, versionNo: 1, approvedAt: '2026-11-01T10:00:00Z', decidedByName: 'Mod A' },
        ]}
        removalHistory={[
          {
            itemId: 22,
            decisionType: 'ContentReport',
            outcome: 'RemoveAndLock',
            status: 'Archived',
            archivedReason: 'Copyright',
            reason: 'Ảnh minh họa trùng bản quyền',
            violatedParts: ['illustration', 'cover'],
            targetVersionId: 100,
            targetVersionNo: 1,
            decidedAt: '2026-11-10T14:30:00Z',
            decidedByName: 'Mod B',
          },
        ]}
      />,
    );
    expect(timelineHtml).not.toContain('Truyện từng được duyệt công khai ở phiên bản trước');
    // Mới nhất ở trên: lần gỡ đứng trước lần duyệt cũ, mỗi mốc ghi rõ nguồn, phiên bản và người xử lý.
    expect(timelineHtml).toContain('Báo cáo nội dung · Phiên bản V1 · Kiểm duyệt viên Mod B');
    expect(timelineHtml).toContain('Phiên bản V1 · Kiểm duyệt viên Mod A');
    expect(timelineHtml.indexOf('Gỡ &amp; khóa truyện')).toBeGreaterThan(-1);
    expect(timelineHtml.indexOf('Gỡ &amp; khóa truyện')).toBeLessThan(timelineHtml.indexOf('Phê duyệt công khai'));
    expect(timelineHtml.match(/Mới nhất/g)).toHaveLength(1);
    expect(timelineHtml).not.toContain('Xem thêm');
    expect(timelineHtml).toContain('Tranh minh họa');
    expect(timelineHtml).toContain('Ảnh bìa');
    expect(timelineHtml).toContain('Ảnh minh họa trùng bản quyền');

    const dlgHtml = renderToStaticMarkup(
      <RemovalReasonDialog
        open
        title="Ngôi Nhà Nhỏ"
        pub={{
          storyId: 44,
          versionId: 100,
          isPublished: false,
          reviewStatus: 'Rejected',
          openItemId: null,
          openItemType: null,
          openItemStatus: null,
          isArchived: true,
          moderationOutcome: 'RemoveAndLock',
          violatedParts: ['illustration'],
          targetVersionId: 100,
          targetVersionNo: 1,
          archivedReason: 'Copyright',
          latestDecisionReason: 'Ảnh minh họa trùng bản quyền',
          priorApprovals: [
            { itemId: 11, versionId: 100, versionNo: 1, approvedAt: '2026-11-01T10:00:00Z' },
          ],
          removalHistory: [
            {
              itemId: 22,
              decisionType: 'ContentReport',
              outcome: 'RemoveAndLock',
              status: 'Archived',
              archivedReason: 'Copyright',
              reason: 'Ảnh minh họa trùng bản quyền',
              violatedParts: ['illustration'],
              targetVersionId: 100,
              targetVersionNo: 1,
              decidedAt: '2026-11-10T14:30:00Z',
            },
          ],
        }}
        onClose={vi.fn()}
      />,
    );
    expect(dlgHtml).toContain('Ngôi Nhà Nhỏ');
    expect(dlgHtml).toContain('Gỡ &amp; khóa truyện');
    expect(dlgHtml).toContain('Tranh minh họa');
    expect(dlgHtml).toContain('Ảnh minh họa trùng bản quyền');
    expect(dlgHtml).toContain('Lịch sử duyệt &amp; gỡ truyện');
  });
});
