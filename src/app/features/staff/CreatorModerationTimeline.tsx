'use client';

import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Lock, Pencil, type LucideIcon } from 'lucide-react';
import { archivedReasonLabel } from '@/app/lib/notifications';
import type { CreatorApprovalHistoryItemDto, CreatorModerationDecisionHistoryItemDto } from '@/app/types/backendContracts';
import { moderationOutcomeLabel, violatedPartLabel } from './ModerationStoryOutcomeFields';
import { fmt } from './ui';

type TimelineEntry =
  | {
      key: string;
      kind: 'approval';
      at: string;
      atMs: number;
      versionNo: number;
      decidedByName?: string | null;
    }
  | {
      key: string;
      kind: 'decision';
      at: string;
      atMs: number;
      item: CreatorModerationDecisionHistoryItemDto;
    };

const DECISION_TYPE_LABELS: Record<string, string> = {
  PublicStoryReview: 'Kiểm duyệt xuất bản',
  ContentReport: 'Báo cáo nội dung',
  PublicStoryRemoval: 'Yêu cầu gỡ truyện',
};

type EntryView = { title: string; tone: 'ok' | 'wait' | 'flag'; icon: LucideIcon };

function decisionView(item: CreatorModerationDecisionHistoryItemDto): EntryView {
  if (item.outcome === 'RemoveAndLock' || item.status === 'Archived' || item.status === 'Rejected') {
    return { title: moderationOutcomeLabel('RemoveAndLock'), tone: 'flag', icon: Lock };
  }
  if (item.outcome === 'RequestEditAndResubmit' || item.status === 'ChangesRequested') {
    return { title: moderationOutcomeLabel('RequestEditAndResubmit'), tone: 'wait', icon: Pencil };
  }
  return { title: moderationOutcomeLabel(item.outcome), tone: 'ok', icon: Check };
}

/**
 * Các mốc duyệt, yêu cầu sửa và gỡ của một truyện, mới nhất ở trên. Lịch sử dài thì chỉ hiện sẵn vài mốc đầu
 * (3 trong hộp chi tiết, 1 trong khung nhắc sửa), phần cũ hơn mở bằng nút Xem thêm.
 */
export default function CreatorModerationTimeline({
  priorApprovals = [],
  removalHistory = [],
  compact = false,
}: {
  priorApprovals?: CreatorApprovalHistoryItemDto[] | null;
  removalHistory?: CreatorModerationDecisionHistoryItemDto[] | null;
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const approvals = priorApprovals ?? [];
  const removals = removalHistory ?? [];
  if (approvals.length === 0 && removals.length === 0) return null;

  const entries: TimelineEntry[] = [
    ...approvals.map((a, idx) => ({
      key: `app-${a.itemId ?? a.versionId}-${idx}`,
      kind: 'approval' as const,
      at: a.approvedAt,
      atMs: Date.parse(a.approvedAt) || 0,
      versionNo: a.versionNo,
      decidedByName: a.decidedByName,
    })),
    ...removals.map((r, idx) => ({
      key: `rem-${r.itemId ?? idx}-${r.decidedAt}`,
      kind: 'decision' as const,
      at: r.decidedAt,
      atMs: Date.parse(r.decidedAt) || 0,
      item: r,
    })),
  ].sort((a, b) => b.atMs - a.atMs);

  const visibleCount = compact ? 1 : 3;
  const olderCount = entries.length - visibleCount;

  return (<>
    <ol className={`mod-log${compact ? ' compact' : ''}`}>
      {(expanded ? entries : entries.slice(0, visibleCount)).map((entry, index) => {
        const item = entry.kind === 'decision' ? entry.item : null;
        const view: EntryView = item ? decisionView(item) : { title: 'Phê duyệt công khai', tone: 'ok', icon: Check };
        const Icon = view.icon;
        const versionNo = entry.kind === 'approval' ? entry.versionNo : entry.item.targetVersionNo;
        const decidedBy = entry.kind === 'approval' ? entry.decidedByName : entry.item.decidedByName;
        const meta = [
          item && (DECISION_TYPE_LABELS[item.decisionType] ?? item.decisionType),
          versionNo != null && `Phiên bản V${versionNo}`,
          decidedBy && `Kiểm duyệt viên ${decidedBy}`,
        ].filter(Boolean).join(' · ');
        const groupLabel = item ? archivedReasonLabel(item.archivedReason) : null;
        const parts = item?.violatedParts ?? [];
        const reason = item?.reason?.trim();
        return (
          <li key={entry.key} className={`mod-log-item ${view.tone}`}>
            <span className="mod-log-dot"><Icon className="ic" aria-hidden="true" /></span>
            <div className="mod-log-body">
              <div className="mod-log-head">
                <b>{view.title}</b>
                {index === 0 && entries.length > 1 && <span className="pill draft">Mới nhất</span>}
                <time dateTime={entry.at}>{fmt(entry.at)}</time>
              </div>
              {meta && <div className="mod-log-meta">{meta}</div>}
              {groupLabel && (
                <div className="mod-log-tags"><span>Nhóm vi phạm:</span><span className="pill flag">{groupLabel}</span></div>
              )}
              {parts.length > 0 && (
                <div className="mod-log-tags">
                  <span>{view.tone === 'flag' ? 'Phần vi phạm:' : 'Phần cần sửa:'}</span>
                  {parts.map((part) => <span key={part} className={`pill ${view.tone === 'flag' ? 'flag' : 'wait'}`}>{violatedPartLabel(part)}</span>)}
                </div>
              )}
              {reason && <p className="mod-log-reason"><span>Lý do:</span> {reason}</p>}
            </div>
          </li>
        );
      })}
    </ol>
    {olderCount > 0 && (
      <button type="button" className="btn btn-g mod-log-more" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? <ChevronUp className="ic" aria-hidden="true" /> : <ChevronDown className="ic" aria-hidden="true" />}
        {expanded ? 'Thu gọn' : `Xem thêm ${olderCount} mốc cũ hơn`}
      </button>
    )}
  </>);
}
