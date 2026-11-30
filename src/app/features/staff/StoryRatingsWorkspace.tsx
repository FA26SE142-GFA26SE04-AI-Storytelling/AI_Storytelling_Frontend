'use client';
import '@/app/styles/features/staff/moderator-workspaces.css';
import { STORY_RATING_SECTIONS } from './moderationConfig';
import { ModerationWorkspaceShell, QueueSummaryCard } from './ModerationQueuePrimitives';
import StoryRatingReviewPanel from './StoryRatingReviewPanel';
import { useModerationSectionQueue } from './useModerationSectionQueue';

export default function StoryRatingsWorkspace() {
  const q = useModerationSectionQueue({ itemType: 'StoryRating', initialStatus: 'Open', pageSize: 10 });
  const current = q.selectedItem;
  const renderCard = (item: (typeof q.items)[number]) => item.status === 'Claimed' && q.user?.id != null && item.claimedByUserId === q.user.id ? (
    <StoryRatingReviewPanel
      key={`${q.user?.id ?? 'anon'}:${item.id}`}
      id={item.id}
      queueItem={item}
      onDecision={() => {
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
      onClaim={item.status === 'Pending' ? () => {
        void q.claimItem(item.id);
      } : undefined}
    />
  );
  const detail = current ? renderCard(current) : null;

  return (
    <ModerationWorkspaceShell
      title="Đánh giá truyện"
      description="Xử lý đánh giá của phụ huynh bị báo cáo hoặc bị bộ lọc tự động giữ lại."
      sections={STORY_RATING_SECTIONS}
      status={q.status}
      onStatusChange={q.setStatus}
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
      detail={detail}
      renderCard={renderCard}
      claimFocusKey={q.claimFocusKey}
    />
  );
}
