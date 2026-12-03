'use client';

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

function decisionTitle(item: CreatorModerationDecisionHistoryItemDto): string {
  const source = DECISION_TYPE_LABELS[item.decisionType] ?? item.decisionType;
  if (item.outcome === 'RemoveAndLock' || item.status === 'Archived' || item.status === 'Rejected') {
    return `${source}: ${moderationOutcomeLabel('RemoveAndLock')}`;
  }
  if (item.outcome === 'RequestEditAndResubmit' || item.status === 'ChangesRequested') {
    return `${source}: ${moderationOutcomeLabel('RequestEditAndResubmit')}`;
  }
  return `${source}: ${moderationOutcomeLabel(item.outcome)}`;
}

export default function CreatorModerationTimeline({
  priorApprovals = [],
  removalHistory = [],
  compact = false,
}: {
  priorApprovals?: CreatorApprovalHistoryItemDto[] | null;
  removalHistory?: CreatorModerationDecisionHistoryItemDto[] | null;
  compact?: boolean;
}) {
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
  ].sort((a, b) => a.atMs - b.atMs);

  const hadPriorApprovalBeforeRemoval = approvals.length > 0 && removals.length > 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? 6 : 10, marginTop: compact ? 6 : 0 }}>
      {hadPriorApprovalBeforeRemoval && (
        <small style={{ opacity: 0.9 }}>
          Truyện từng được duyệt công khai ở phiên bản trước, sau đó bị xử lý ở quyết định kiểm duyệt tiếp theo.
        </small>
      )}
      <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: compact ? 6 : 8 }}>
        {entries.map((entry) => {
          if (entry.kind === 'approval') {
            return (
              <li key={entry.key}>
                <div>
                  <b>Phê duyệt công khai phiên bản V{entry.versionNo}</b>
                  {entry.decidedByName ? ` · ${entry.decidedByName}` : ''}
                </div>
                <small style={{ opacity: 0.8 }}>{fmt(entry.at)}</small>
              </li>
            );
          }
          const { item } = entry;
          const groupLabel = archivedReasonLabel(item.archivedReason);
          const parts = item.violatedParts ?? [];
          return (
            <li key={entry.key}>
              <div>
                <b>{decisionTitle(item)}</b>
                {item.targetVersionNo != null ? ` (V${item.targetVersionNo})` : ''}
                {item.decidedByName ? ` · ${item.decidedByName}` : ''}
              </div>
              {groupLabel && (
                <div>
                  <small>Nhóm vi phạm: <b>{groupLabel}</b></small>
                </div>
              )}
              {parts.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 2 }}>
                  {parts.map((part) => (
                    <span key={part} className="pill flag">{violatedPartLabel(part)}</span>
                  ))}
                </div>
              )}
              {item.reason?.trim() && <div><span>Lý do: {item.reason.trim()}</span></div>}
              <small style={{ opacity: 0.8 }}>{fmt(entry.at)}</small>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
