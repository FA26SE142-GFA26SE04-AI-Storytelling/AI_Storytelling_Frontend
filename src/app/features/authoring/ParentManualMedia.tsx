'use client';
import { useState } from 'react';
import { WandSparkles } from 'lucide-react';
import { useAccessLookup } from '@/app/features/staff/staffAccess';
import MediaProgress from '@/app/features/studio/MediaProgress';
import NarrationModePicker from '@/app/features/studio/NarrationModePicker';
import type { NarrationMode } from '@/app/types/aiStory';

/**
 * Bước 3 (tùy chọn) của truyện gia đình: nhờ AI vẽ tranh và tạo giọng đọc từ nội dung đã xác nhận
 * (`parent/stories/{id}/manual/media/generate`), rồi theo dõi và xác nhận gói như luồng Creator.
 */
export default function ParentManualMedia({ storyId, versionId, active, disabled, onGenerate, onChanged, onWorkingChange, onReady }: {
  storyId: number; versionId: number; active: boolean; disabled: boolean; onGenerate: (narrationMode?: NarrationMode) => void; onChanged: () => void;
  onWorkingChange?: (value: boolean) => void; onReady?: () => void;
}) {
  const [narrationMode, setNarrationMode] = useState<NarrationMode>('standard');
  // API tiến độ và gói media cũng cần quyền này nên thiếu quyền thì không tải.
  const canMedia = useAccessLookup()('media.generate').state !== 'Hidden';
  if (!canMedia) return <p className="notice warn" role="status" data-inline-notice>Quản trị viên đã tắt quyền sinh tranh và âm thanh của bạn. Bé vẫn đọc được truyện bằng chữ.</p>;
  return <MediaProgress storyId={storyId} versionId={versionId} active={active} disabled={disabled} stepNo={3} onChanged={onChanged} onWorkingChange={onWorkingChange} onReady={onReady}
    idle={<div className="pa-step">
      <p className="sub">Bước này không bắt buộc. Bỏ qua thì bé đọc truyện bằng chữ.</p>
      <NarrationModePicker value={narrationMode} disabled={disabled} onChange={setNarrationMode} />
      <div className="pa-actions"><button className="btn btn-p" disabled={disabled} onClick={() => onGenerate(narrationMode)}><WandSparkles className="ic" />Tạo tranh và giọng đọc</button></div>
    </div>} />;
}
