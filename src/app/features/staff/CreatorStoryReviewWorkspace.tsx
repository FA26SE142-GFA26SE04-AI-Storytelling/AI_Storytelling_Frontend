'use client';
import '@/app/styles/features/staff/moderator-workspaces.css';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { LibraryBig } from 'lucide-react';
import { PUBLIC_STORY_SECTIONS } from './moderationConfig';
import { ModerationWorkspaceShell, QueueSummaryCard } from './ModerationQueuePrimitives';
import PublicStoryReviewPanel from './PublicStoryReviewPanel';
import { queueReservation } from './moderationQueueDisplay';
import { useModerationSectionQueue } from './useModerationSectionQueue';

/** Truyện gửi lại dành cho chính mình: mở ra là nhận luôn, không cần bấm. `children` hiện trong lúc chờ hoặc khi nhận lỗi. */
function OpenReserved({ itemId, onOpen, children }: { itemId: number; onOpen: (itemId: number) => void; children: ReactNode }) {
  useEffect(() => { onOpen(itemId); }, [itemId, onOpen]);
  return children;
}

/** Tài liệu 01 — Trang Duyệt truyện Creator (cố định PublicStoryReview, một status mỗi phân khu). */
export default function CreatorStoryReviewWorkspace({ go }: { go?: (pageId: string) => void }) {
  const q = useModerationSectionQueue({ itemType: 'PublicStoryReview', initialStatus: 'Open', pageSize: 10 });
  const [outcomeBanner, setOutcomeBanner] = useState<'Approved' | 'ChangesRequested' | 'Rejected' | null>(null);
  const current = q.selectedItem;
  const { claimItem } = q;
  // Mỗi truyện chỉ tự nhận một lần: hết giờ giữ mà trang vẫn mở thì phải bấm lại, không giữ mãi.
  const autoOpened = useRef(new Set<number>());
  const openReserved = useCallback((itemId: number) => {
    if (autoOpened.current.has(itemId)) return;
    autoOpened.current.add(itemId);
    void claimItem(itemId);
  }, [claimItem]);
  const renderItem = (item: (typeof q.items)[number]) => item.status === 'Claimed' && q.user?.id != null && item.claimedByUserId === q.user.id ? (
    <PublicStoryReviewPanel
      key={`${q.user?.id ?? 'anon'}:${item.id}`}
      id={item.id}
      queueItem={item}
      onDecision={outcome => {
        setOutcomeBanner(outcome ?? null);
        q.reload();
      }}
      onAccessRevoked={msg => {
        setOutcomeBanner(null);
        q.setActionNote({
          ok: false,
          text: `${msg} Hàng đợi đã được tải lại; bài cần được người có phân công nhận lại.`,
        });
        q.reload();
      }}
    />
  ) : (
    <QueueSummaryCard
      item={item}
      me={q.user?.id}
      myName={q.user?.fullName || q.user?.username}
      userRole={q.user?.role}
      busy={q.claiming}
      claimLabel={queueReservation(item, q.user?.id)?.mine ? 'Mở và duyệt' : 'Nhận và xử lý'}
      onClaim={item.status === 'Pending' ? () => {
        setOutcomeBanner(null);
        void q.claimItem(item.id);
      } : undefined}
    />
  );
  const renderCard = (item: (typeof q.items)[number]) => queueReservation(item, q.user?.id)?.mine
    ? <OpenReserved key={`open:${item.id}`} itemId={item.id} onOpen={openReserved}>{renderItem(item)}</OpenReserved>
    : renderItem(item);
  const detail = current ? renderCard(current) : null;

  const banner = outcomeBanner === 'Approved' ? (
    <div className="notice ok mod-banner" role="status" data-inline-notice>
      <span>Đã duyệt và công khai truyện lên thư viện cộng đồng.</span>
      {go && (
        <button type="button" className="btn btn-s" onClick={() => go('published')}>
          <LibraryBig className="ic" />Mở Rà soát thư viện
        </button>
      )}
    </div>
  ) : outcomeBanner ? (
    <div className="notice ok mod-banner" role="status" data-inline-notice>
      <span>
        {outcomeBanner === 'ChangesRequested'
          ? 'Đã gửi yêu cầu chỉnh sửa cho nhà sáng tạo nội dung.'
          : 'Đã ghi nhận quyết định từ chối phiên bản.'}
      </span>
    </div>
  ) : null;

  return (
    <ModerationWorkspaceShell
      title="Duyệt truyện nhà sáng tạo"
      description="Tiếp nhận và duyệt phiên bản truyện do nhà sáng tạo nội dung gửi lên thư viện công khai."
      sections={PUBLIC_STORY_SECTIONS}
      status={q.status}
      onStatusChange={next => {
        setOutcomeBanner(null);
        q.setStatus(next);
      }}
      priority={q.priority}
      onPriorityChange={q.setPriority}
      showPriorityFilter={false}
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
      onReload={() => {
        setOutcomeBanner(null);
        q.reload();
      }}
      banner={banner}
      detail={detail}
      renderCard={renderCard}
      claimFocusKey={q.claimFocusKey}
    />
  );
}
