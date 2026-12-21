'use client';

import { FolderOpen, Pencil, Sparkles, type LucideIcon } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import { archivedReasonLabel } from '@/app/lib/notifications';
import { coverFor } from '@/app/lib/storyView';
import type { CreatorContentReportDto, CreatorPublicationStatus } from '@/app/types/backendContracts';
import type { CreatorDraft } from '@/app/types/creator';
import { REPORT_REASON } from './ContentReportReviewPanel';
import CreatorModerationTimeline from './CreatorModerationTimeline';
import { rejectionReasonLabel, violatedPartLabel } from './ModerationStoryOutcomeFields';
import { fmt } from './ui';

export type ReportStateView = { label: string; tone: string; icon: LucideIcon; note: string };

/**
 * Popup chi tiết một báo cáo: bìa và thông tin truyện, quyết định của kiểm duyệt viên, lịch sử duyệt & gỡ và việc Creator cần làm.
 * Truyện đã gỡ & khóa chỉ xem được ở đây (không còn kệ riêng ở "Truyện của tôi").
 */
export default function CreatorReportDetailDialog({ report: it, story, pub, view, canReuse, reusing, onReuseIdea, onClose, onOpenStory }: {
  report: CreatorContentReportDto;
  story?: CreatorDraft;
  /** Trạng thái công khai của truyện (lịch sử duyệt & gỡ); null khi chưa tải xong hoặc lỗi. */
  pub: CreatorPublicationStatus | null;
  view: ReportStateView;
  canReuse: boolean;
  reusing: boolean;
  onReuseIdea: () => void;
  onClose: () => void;
  onOpenStory: () => void;
}) {
  const Icon = view.icon;
  const archiveLabel = archivedReasonLabel(it.archivedReason ?? pub?.archivedReason);
  const canEdit = it.state === 'ChangesRequested' && !it.storyLocked;
  const reason = it.decisionReason?.trim() || pub?.latestDecisionReason?.trim() || '';
  const violatedParts = it.violatedParts.length ? it.violatedParts : pub?.violatedParts ?? [];
  const age = story?.age ? `${story.age} tuổi` : story?.ageBand ? `${story.ageBand} tuổi` : '';
  const facts: [string, string][] = [
    ['Lý do báo cáo', REPORT_REASON[it.reason] ?? it.reason],
    ['Nguồn', it.isInternalReview ? 'Rà soát nội bộ' : 'Báo cáo từ cộng đồng'],
    ...(it.versionNo != null ? [['Phiên bản bị xử lý', `V${it.versionNo}`] as [string, string]] : []),
    ...(story?.genre ? [['Thể loại', story.genre] as [string, string]] : []),
    ...(age ? [['Độ tuổi', age] as [string, string]] : []),
    ['Gửi lúc', fmt(it.reportedAt)],
    ...(it.revisionDueAt ? [['Hạn sửa', fmt(it.revisionDueAt)] as [string, string]] : []),
    ...(it.decidedAt ? [['Thời điểm xử lý', fmt(it.decidedAt)] as [string, string]] : []),
    ...(it.state === 'ChangesRequested' && (it.findingCount ?? 0) > 0
      ? [['Phản hồi mục cần sửa', `Đã phản hồi ${it.answeredFindingCount ?? 0}/${it.findingCount}`] as [string, string]] : []),
  ];
  const hasHistory = !!(pub?.priorApprovals?.length || pub?.removalHistory?.length);

  return (
    <Dialog title="Chi tiết báo cáo" onClose={onClose} wide className="creator-report-dialog">
      <div className="creator-report-detail">
        <div className="creator-report-head">
          <div className="cover cover-portrait" style={{ background: coverFor(story?.coverImageUrl) }} aria-hidden="true" />
          <div className="creator-report-head-main">
            <h3 className="display creator-report-dialog-title">{it.storyTitle || story?.title || `Truyện #${it.storyId}`}</h3>
            <span className={`pill ${view.tone}`}><Icon className="ic" aria-hidden="true" />{view.label}</span>
            <dl className="creator-report-facts">
              {facts.map(([k, v]) => (
                <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
          </div>
        </div>

        <p className={`creator-report-callout ${view.tone}`}>{view.note}</p>

        {archiveLabel && (
          <div className="creator-report-tags">
            <span className="creator-report-label">Nhóm vi phạm</span>
            <span className="pill flag">{archiveLabel}</span>
          </div>
        )}
        {violatedParts.length > 0 && (
          <div className="creator-report-tags">
            <span className="creator-report-label">Phần vi phạm</span>
            {violatedParts.map((p) => <span key={p} className="pill flag">{violatedPartLabel(p)}</span>)}
          </div>
        )}
        {(it.rejectionReasons?.length ?? 0) > 0 && (
          <div className="creator-report-tags">
            <span className="creator-report-label">Lý do gỡ</span>
            {it.rejectionReasons!.map((code) => <span key={code} className="pill flag">{rejectionReasonLabel(code)}</span>)}
          </div>
        )}
        {(reason || it.decidedAt) && (
          <div className="st-quote">
            <small>Lý do từ kiểm duyệt viên</small>
            <p className="mod-pre creator-report-quote">{reason || 'Không có ghi chú chi tiết.'}</p>
          </div>
        )}

        {hasHistory && (
          <div className="creator-report-history">
            <span className="creator-report-label">Lịch sử duyệt &amp; gỡ truyện</span>
            <CreatorModerationTimeline priorApprovals={pub?.priorApprovals} removalHistory={pub?.removalHistory} />
          </div>
        )}

        {(it.state !== 'RemovedAndLocked' || canReuse) && (
          <div className="row creator-report-actions">
            {canReuse && (
              <button type="button" className="btn btn-s" disabled={reusing} onClick={onReuseIdea}>
                <Sparkles className="ic" />{reusing ? 'Đang tải ý tưởng…' : 'Dùng lại ý tưởng'}
              </button>
            )}
            {it.state !== 'RemovedAndLocked' && (canEdit ? (
              <button type="button" className="btn btn-p" onClick={onOpenStory}><Pencil className="ic" />Mở truyện để sửa</button>
            ) : (
              <button type="button" className="btn btn-g" onClick={onOpenStory}><FolderOpen className="ic" />Xem truyện</button>
            ))}
          </div>
        )}
      </div>
    </Dialog>
  );
}
