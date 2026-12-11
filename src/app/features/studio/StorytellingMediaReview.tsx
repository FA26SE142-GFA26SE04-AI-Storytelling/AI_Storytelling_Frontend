'use client';

import { aiStoryCreationService as api } from '@/app/services/aiStoryCreationService';
import StorytellingWorkspace from './StorytellingWorkspace';
import { useStorytellingPackage } from './useStorytellingPackage';

/** Duyệt hội thoại đặt trong luồng trang (truyện tự viết, gói gia đình): cùng giao diện với tab Hội thoại, chỉ tải khi người dùng bấm xem. */
export default function StorytellingMediaReview({ storyId, disabled, canReopen, onConfirmedChange }: {
  storyId: number;
  disabled: boolean;
  canReopen?: boolean;
  /** Báo khi biết gói hội thoại đã được xác nhận hay chưa (sau mỗi lần tải/cập nhật). */
  onConfirmedChange?: (confirmed: boolean) => void;
}) {
  const conversation = useStorytellingPackage({ storyId, disabled, canReopen, onConfirmedChange });
  const { pack, action, error, run } = conversation;
  if (pack) return <div className="stw-inline"><StorytellingWorkspace conversation={conversation} /></div>;
  return (
    <div className="studio-actions" aria-busy={!!action}>
      <button type="button" className="btn btn-s" disabled={!!action} onClick={() => void run('load', () => api.getStorytellingPackage(storyId))}>Xem gói hội thoại</button>
      {action && <p role="status">Đang tải gói hội thoại…</p>}
      {error && <p className="notice err" role="alert" data-inline-notice>{error.text}</p>}
    </div>
  );
}
