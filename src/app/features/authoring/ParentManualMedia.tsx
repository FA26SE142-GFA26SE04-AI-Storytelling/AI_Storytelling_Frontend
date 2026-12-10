'use client';
import { useCallback, useState } from 'react';
import { MessageCircle, WandSparkles } from 'lucide-react';
import { useAccessLookup } from '@/app/features/staff/staffAccess';
import MediaProgress from '@/app/features/studio/MediaProgress';
import NarrationModePicker from '@/app/features/studio/NarrationModePicker';
import StorytellingMediaReview from '@/app/features/studio/StorytellingMediaReview';
import type { MediaProgressDto, NarrationMode } from '@/app/types/aiStory';

export function manualConversationVisible(active: boolean, progress: MediaProgressDto | null): boolean {
  return active && !!progress?.isReady && !!progress.storytellingAvailable;
}

/** Đang tải lại thì tiến độ tạm rỗng: giữ bản cũ để không gỡ thẻ hội thoại (mất câu phụ huynh đang sửa dở). */
export function nextManualProgress(prev: MediaProgressDto | null, incoming: MediaProgressDto | null): MediaProgressDto | null {
  return incoming ?? prev;
}

/** Gói hội thoại của truyện thủ công cho một bé: chỉ hiện sau khi phụ huynh đã xác nhận gói media (truyện Ready) và máy chủ bật tính năng. */
export function ParentManualConversation({ storyId, ready, disabled }: { storyId: number; ready: boolean; disabled: boolean }) {
  if (!ready) return null;
  return <section className="pa-card" aria-label="Hội thoại với người kể">
    <div className="pa-head"><h3><MessageCircle className="ic" aria-hidden />Hội thoại với người kể</h3></div>
    <div className="pa-step">
      <p className="sub">Câu người kể hỏi và trả lời bé. Bạn nghe thử và xác nhận trước khi giao truyện cho bé.</p>
      <StorytellingMediaReview storyId={storyId} disabled={disabled} hideHeading />
    </div>
  </section>;
}

/**
 * Bước 3 (tùy chọn) của truyện gia đình: nhờ AI vẽ tranh và tạo giọng đọc từ nội dung đã xác nhận
 * (`parent/stories/{id}/manual/media/generate`), rồi theo dõi và xác nhận gói như luồng Creator.
 */
export default function ParentManualMedia({ storyId, versionId, active, disabled, onGenerate, onChanged, onWorkingChange, onReady }: {
  storyId: number; versionId: number; active: boolean; disabled: boolean; onGenerate: (narrationMode?: NarrationMode) => void; onChanged: () => void;
  onWorkingChange?: (value: boolean) => void; onReady?: () => void;
}) {
  const [progress, setProgress] = useState<MediaProgressDto | null>(null);
  const [narrationMode, setNarrationMode] = useState<NarrationMode>('standard');
  const onProgress = useCallback((next: MediaProgressDto | null) => setProgress(prev => nextManualProgress(prev, next)), []);
  // API tiến độ và gói media cũng cần quyền này nên thiếu quyền thì không tải.
  const canMedia = useAccessLookup()('media.generate').state !== 'Hidden';
  if (!canMedia) return <p className="notice warn" role="status" data-inline-notice>Quản trị viên đã tắt quyền sinh tranh và âm thanh của bạn. Bé vẫn đọc được truyện bằng chữ.</p>;
  return <><MediaProgress storyId={storyId} versionId={versionId} active={active} disabled={disabled} stepNo={3} onChanged={onChanged} onProgress={onProgress} onWorkingChange={onWorkingChange} onReady={onReady}
    idle={<div className="pa-step">
      <p className="sub">Bước này không bắt buộc. Bỏ qua thì bé đọc truyện bằng chữ.</p>
      <NarrationModePicker value={narrationMode} disabled={disabled} onChange={setNarrationMode} />
      <div className="pa-actions"><button className="btn btn-p" disabled={disabled} onClick={() => onGenerate(narrationMode)}><WandSparkles className="ic" />Tạo tranh và giọng đọc</button></div>
    </div>} />
    <ParentManualConversation key={versionId} storyId={storyId} ready={manualConversationVisible(active, progress)} disabled={disabled} />
  </>;
}
