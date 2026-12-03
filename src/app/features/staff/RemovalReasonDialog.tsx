'use client';

import { Sparkles } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import { archivedReasonLabel } from '@/app/lib/notifications';
import type { CreatorPublicationStatus } from '@/app/types/backendContracts';
import type { CreatorDraft } from '@/app/types/creator';
import CreatorModerationTimeline from './CreatorModerationTimeline';
import { moderationOutcomeLabel, violatedPartLabel } from './ModerationStoryOutcomeFields';
import { fmt } from './ui';

export default function RemovalReasonDialog({
  open,
  title,
  pub,
  draft,
  canReuseIdea = false,
  reusing = false,
  onReuseIdea,
  onClose,
}: {
  open: boolean;
  title: string;
  pub: CreatorPublicationStatus | null;
  draft?: CreatorDraft | null;
  canReuseIdea?: boolean;
  reusing?: boolean;
  onReuseIdea?: () => void;
  onClose: () => void;
}) {
  if (!open) return null;

  const outcome = pub?.moderationOutcome ?? draft?.moderationOutcome ?? 'RemoveAndLock';
  const violatedParts = (pub?.violatedParts?.length ? pub.violatedParts : draft?.violatedParts) ?? [];
  const targetVersionNo = pub?.targetVersionNo ?? draft?.targetVersionNo ?? draft?.lastVersionNo ?? null;
  const latestRemoval = pub?.removalHistory?.at(-1) ?? null;
  const reason = pub?.latestDecisionReason?.trim() || latestRemoval?.reason?.trim() || null;
  const archiveGroup = archivedReasonLabel(pub?.archivedReason ?? latestRemoval?.archivedReason);
  const decidedAt = pub?.archivedAt ?? pub?.latestDecidedAt ?? latestRemoval?.decidedAt ?? null;

  return (
    <Dialog title="Lý do gỡ &amp; khóa truyện" className="st-dlg" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="row st-wrap" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <b className="display" style={{ fontSize: 'var(--fs-lg)' }}>{title || 'Truyện chưa đặt tên'}</b>
          <span className="pill flag">{moderationOutcomeLabel(outcome)}</span>
        </div>

        <div className="notice err" role="status" data-inline-notice>
          <span>
            Truyện đã bị gỡ và khóa chỉnh sửa theo quyết định kiểm duyệt. Bạn không thể chỉnh sửa nội dung, ảnh bìa, media hoặc gửi duyệt lại truyện này.
          </span>
        </div>

        <div className="st-facts">
          {targetVersionNo != null && (
            <div><small>Phiên bản bị xử lý</small><b>V{targetVersionNo}</b></div>
          )}
          {archiveGroup && (
            <div><small>Nhóm vi phạm</small><b>{archiveGroup.charAt(0).toUpperCase() + archiveGroup.slice(1)}</b></div>
          )}
          {decidedAt && (
            <div><small>Thời điểm xử lý</small><b>{fmt(decidedAt)}</b></div>
          )}
        </div>

        {violatedParts.length > 0 && (
          <div className="field">
            <span className="lbl">Phần vi phạm</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {violatedParts.map((part) => (
                <span key={part} className="pill flag">{violatedPartLabel(part)}</span>
              ))}
            </div>
          </div>
        )}

        <div className="st-quote">
          <small>Lý do từ kiểm duyệt viên</small>
          <p className="mod-pre">{reason || 'Không có ghi chú chi tiết.'}</p>
        </div>

        {(pub?.priorApprovals?.length || pub?.removalHistory?.length) ? (
          <div className="field">
            <span className="lbl">Lịch sử duyệt &amp; gỡ truyện</span>
            <CreatorModerationTimeline priorApprovals={pub?.priorApprovals} removalHistory={pub?.removalHistory} />
          </div>
        ) : null}

        <div className="row st-wrap" style={{ justifyContent: 'flex-end' }}>
          {canReuseIdea && onReuseIdea && (
            <button type="button" className="btn btn-s" disabled={reusing} onClick={onReuseIdea}>
              <Sparkles className="ic" />{reusing ? 'Đang tải ý tưởng…' : 'Dùng lại ý tưởng'}
            </button>
          )}
          <button type="button" className="btn btn-p" onClick={onClose}>Đóng</button>
        </div>
      </div>
    </Dialog>
  );
}
