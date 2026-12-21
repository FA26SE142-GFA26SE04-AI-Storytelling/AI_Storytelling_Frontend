'use client';
import '@/app/styles/features/staff/moderator-workspaces.css';
import { useState } from 'react';
import { CONTENT_REPORT_SECTIONS } from './moderationConfig';
import { ModerationWorkspaceShell, QueueSummaryCard } from './ModerationQueuePrimitives';
import ContentReportReviewPanel, { type DecisionInfo } from './ContentReportReviewPanel';
import { changesRequestedBannerText } from './findingSeverity';
import { useModerationSectionQueue } from './useModerationSectionQueue';

/** Tài liệu 06 — Trang Báo cáo nội dung (cố định ContentReport). */
export default function ContentReportsWorkspace() {
  const q = useModerationSectionQueue({ itemType: 'ContentReport', initialStatus: 'Open', pageSize: 10 });
  const [outcomeBanner, setOutcomeBanner] = useState<'Dismissed' | 'Archived' | 'ChangesRequested' | null>(null);
  const [decisionInfo, setDecisionInfo] = useState<DecisionInfo>({});
  const current = q.selectedItem;
  const summaryNotice = (item: (typeof q.items)[number]) => item.status === 'Archived'
    ? 'Hồ sơ báo cáo đã xử lý gỡ vi phạm & khóa truyện. Truyện đã được ngừng hiển thị và các hồ sơ liên quan đã được đóng.'
    : item.status === 'ChangesRequested'
      ? 'Hồ sơ báo cáo đã yêu cầu nhà sáng tạo chỉnh sửa & gửi duyệt lại.'
      : item.status === 'Dismissed'
        ? 'Báo cáo đã được bác; nội dung giữ nguyên trạng thái.'
        : undefined;

  const renderCard = (item: (typeof q.items)[number]) => item.status === 'Claimed' && q.user?.id != null && item.claimedByUserId === q.user.id ? (
    <ContentReportReviewPanel
      key={`${q.user?.id ?? 'anon'}:${item.id}`}
      id={item.id}
      queueItem={item}
      onDecision={(outcome, info) => {
        setOutcomeBanner(outcome ?? null);
        setDecisionInfo(info ?? {});
        q.reload();
      }}
    />
  ) : (
    <QueueSummaryCard
      item={item}
      me={q.user?.id}
      myName={q.user?.fullName || q.user?.username}
      busy={q.claiming}
      claimLabel="Nhận và xử lý"
      summaryNotice={summaryNotice(item)}
      onClaim={item.status === 'Pending' ? () => {
        setOutcomeBanner(null);
        void q.claimItem(item.id);
      } : undefined}
    />
  );
  const detail = current ? renderCard(current) : null;

  const banner = outcomeBanner ? (
    <div className="notice ok mod-banner" role="status" data-inline-notice>
      <span>
        {outcomeBanner === 'Dismissed'
          ? 'Đã bác báo cáo; nội dung được giữ nguyên.'
          : outcomeBanner === 'ChangesRequested'
            ? changesRequestedBannerText(decisionInfo)
            : 'Đã xử lý gỡ nội dung vi phạm, khóa chỉnh sửa và lưu hồ sơ báo cáo.'}
      </span>
    </div>
  ) : null;

  return (
    <ModerationWorkspaceShell
      title="Báo cáo nội dung"
      description="Tiếp nhận và xử lý báo cáo vi phạm nội dung từ cộng đồng và rà soát thư viện."
      sections={CONTENT_REPORT_SECTIONS}
      status={q.status}
      onStatusChange={next => {
        setOutcomeBanner(null);
        q.setStatus(next);
      }}
      priority={q.priority}
      onPriorityChange={q.setPriority}
      onlyOverdue={q.onlyOverdue}
      onOnlyOverdueChange={q.setOnlyOverdue}
      items={q.items}
      selectedId={q.selectedId}
      onSelect={q.setSelectedId}
      currentUserId={q.user?.id}
      loading={q.loading}
      error={q.error}
      actionNote={q.actionNote}
      totalCount={q.totalCount}
      pageIndex={q.pageIndex}
      totalPages={q.totalPages}
      hasNextPage={q.hasNextPage}
      onPageChange={q.setPageIndex}
      onReload={q.reload}
      banner={banner}
      detail={detail}
      renderCard={renderCard}
      claimFocusKey={q.claimFocusKey}
    />
  );
}
