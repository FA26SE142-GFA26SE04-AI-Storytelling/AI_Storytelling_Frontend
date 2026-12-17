'use client';
import { useEffect, useRef } from 'react';
import { MessageCircle } from 'lucide-react';
import { aiStoryCreationService as api } from '@/app/services/aiStoryCreationService';
import StorytellingMediaReview from '@/app/features/studio/StorytellingMediaReview';

/**
 * Gói hội thoại cho truyện tự viết (dùng chung mọi bé đọc truyện này): phụ huynh tạo, sửa, nghe thử và xác nhận một lần.
 * Báo `onConfirmedChange` để màn gói biết có bật sẵn thành phần "Hội thoại với người kể" khi chọn bé hay không.
 */
export default function FamilyConversationSection({ storyId, disabled, onConfirmedChange }: {
  storyId: number;
  disabled: boolean;
  onConfirmedChange?: (confirmed: boolean) => void;
}) {
  const notify = useRef(onConfirmedChange);
  useEffect(() => { notify.current = onConfirmedChange; }, [onConfirmedChange]);
  useEffect(() => {
    let alive = true;
    void api.getStorytellingPackage(storyId)
      .then((r) => { if (alive) notify.current?.(!!(r.success && r.data?.isConfirmed)); })
      .catch(() => { if (alive) notify.current?.(false); });
    return () => { alive = false; };
  }, [storyId]);

  return <div className="pa-step fp-conversation">
    <h4><MessageCircle className="ic" aria-hidden />Hội thoại với người kể</h4>
    <p className="sub">Câu người kể hỏi và trả lời bé. Bạn nghe thử và xác nhận một lần cho truyện này.</p>
    <StorytellingMediaReview storyId={storyId} disabled={disabled} canReopen={false} onConfirmedChange={(c) => notify.current?.(c)} />
  </div>;
}
