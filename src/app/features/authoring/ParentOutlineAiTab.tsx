'use client';
import { useState } from 'react';
import { ListTree } from 'lucide-react';
import type * as B from '@/app/types/backendContracts';
import type { AssistanceSelection } from '@/app/features/story-workflow/assistanceSelection';
import OutlineBuilder from './OutlineBuilder';
import OutlineExpansionPanel from './OutlineExpansionPanel';
import { emptyOutline } from './outlineModel';
import { issueText } from './issueText';

/** Thêm nguồn gốc một đoạn AI vừa chèn vào danh sách gửi kèm lần lưu kế tiếp (không trùng). */
export function addAssistanceRef(list: B.AssistanceReference[], ref: B.AssistanceReference): B.AssistanceReference[] {
  return list.some(r => r.taskId === ref.taskId && r.stepId === ref.stepId && r.usage === ref.usage) ? list : [...list, ref];
}

/**
 * Tab "AI viết đoạn" ở bước Soạn nội dung của phụ huynh: lập dàn ý rồi nhờ AI viết từng đoạn.
 * Dàn ý chỉ giữ trong bộ nhớ của tab (theo truyện); AI không tự chèn hay tự lưu, phụ huynh chèn rồi bấm Lưu.
 */
export default function ParentOutlineAiTab({ story, snapshot, selection, canUseAi, aiUnavailableReason, disabled, onApply }: {
  story: Pick<B.CreatorDraftDto, 'storyId' | 'revisionToken' | 'selectedVersionId'>;
  snapshot: B.EditorSnapshot; selection: AssistanceSelection | null;
  canUseAi: boolean; aiUnavailableReason: string | null; disabled: boolean;
  onApply: (next: B.EditorSnapshot, ref: B.AssistanceReference) => void;
}) {
  const [outline, setOutline] = useState<B.OutlineInput>(emptyOutline);
  const [editing, setEditing] = useState(false);
  const ideas = outline.sections.flatMap(s => s.lines).filter(l => l.value.trim()).length;
  const locked = disabled || !canUseAi;
  return <section className="pa-card pa-rail-card" aria-label="AI viết đoạn">
    <p className="sub">Ghi dàn ý, chọn một phần rồi nhờ AI viết. Không ghi tên thật, địa chỉ hay trường của bé. Dàn ý chỉ giữ trong lúc trang đang mở.</p>
    {!canUseAi && <p className="notice warn" role="status" data-inline-notice>{issueText(aiUnavailableReason ?? 'AI_SERVICE_UNAVAILABLE')}</p>}
    <button type="button" className="btn btn-s" disabled={locked} onClick={() => setEditing(true)}><ListTree className="ic" />{ideas ? `Sửa dàn ý (${ideas} ý)` : 'Lập dàn ý'}</button>
    {editing && <OutlineBuilder outline={outline} onSave={setOutline} onClose={() => setEditing(false)} />}
    <OutlineExpansionPanel story={story} outline={outline} snapshot={snapshot} selection={selection}
      targetChildProfileId={null} disabled={locked} onApply={onApply} />
  </section>;
}
