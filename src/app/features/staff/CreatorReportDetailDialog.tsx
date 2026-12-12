'use client';

import { FolderOpen, Pencil, type LucideIcon } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import { archivedReasonLabel } from '@/app/lib/notifications';
import { coverFor } from '@/app/lib/storyView';
import type { CreatorContentReportDto } from '@/app/types/backendContracts';
import type { CreatorDraft } from '@/app/types/creator';
import { REPORT_REASON } from './ContentReportReviewPanel';
import { rejectionReasonLabel, violatedPartLabel } from './ModerationStoryOutcomeFields';
import { fmt } from './ui';

export type ReportStateView = { label: string; tone: string; icon: LucideIcon; note: string };

/** Popup chi tiết một báo cáo: bìa và thông tin truyện, quyết định của kiểm duyệt viên và việc Creator cần làm. */
export default function CreatorReportDetailDialog({ report: it, story, view, onClose, onOpenStory }: {
  report: CreatorContentReportDto;
  story?: CreatorDraft;
  view: ReportStateView;
  onClose: () => void;
  onOpenStory: () => void;
}) {
  const Icon = view.icon;
  const archiveLabel = archivedReasonLabel(it.archivedReason);
  const canEdit = it.state === 'ChangesRequested' && !it.storyLocked;
  const age = story?.age ? `${story.age} tuổi` : story?.ageBand ? `${story.ageBand} tuổi` : '';
  const facts: [string, string][] = [
    ['Lý do báo cáo', REPORT_REASON[it.reason] ?? it.reason],
    ['Nguồn', it.isInternalReview ? 'Rà soát nội bộ' : 'Báo cáo từ cộng đồng'],
    ...(it.versionNo != null ? [['Phiên bản', `V${it.versionNo}`] as [string, string]] : []),
    ...(story?.genre ? [['Thể loại', story.genre] as [string, string]] : []),
    ...(age ? [['Độ tuổi', age] as [string, string]] : []),
    ['Gửi lúc', fmt(it.reportedAt)],
    ...(it.decidedAt ? [['Quyết định lúc', fmt(it.decidedAt)] as [string, string]] : []),
  ];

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

        {(archiveLabel || it.violatedParts.length > 0) && (
          <div className="creator-report-tags">
            <span className="creator-report-label">Nhóm vi phạm</span>
            {archiveLabel && <span className="pill flag">{archiveLabel}</span>}
            {it.violatedParts.map((p) => <span key={p} className="pill flag">{violatedPartLabel(p)}</span>)}
          </div>
        )}
        {(it.rejectionReasons?.length ?? 0) > 0 && (
          <div className="creator-report-tags">
            <span className="creator-report-label">Lý do gỡ</span>
            {it.rejectionReasons!.map((code) => <span key={code} className="pill flag">{rejectionReasonLabel(code)}</span>)}
          </div>
        )}
        {it.decisionReason && (
          <div className="st-quote">
            <small>Ghi chú của kiểm duyệt viên</small>
            <p className="mod-pre creator-report-quote">{it.decisionReason}</p>
          </div>
        )}

        {it.state !== 'RemovedAndLocked' && (
          <div className="row creator-report-actions">
            {canEdit ? (
              <button type="button" className="btn btn-p" onClick={onOpenStory}><Pencil className="ic" />Mở truyện để sửa</button>
            ) : (
              <button type="button" className="btn btn-g" onClick={onOpenStory}><FolderOpen className="ic" />Xem truyện</button>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
