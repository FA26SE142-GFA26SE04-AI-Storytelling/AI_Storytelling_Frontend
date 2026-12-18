'use client';
import type { AssistanceSelection } from '@/app/features/story-workflow/assistanceSelection';

export type StoryFormValue = { title: string; content: string; sourceDeclaration: string; rightsDeclaration: string };

/** Các ô soạn truyện dùng chung cho Creator và phụ huynh; phần nguồn nội dung và cam kết quyền hiển thị theo vai trò (mặc định bật cho Creator). */
/** Cam kết bản quyền là một ô tích; backend vẫn nhận chuỗi nên gửi đúng câu cam kết này khi tích. */
const RIGHTS_COMMITMENT = 'Tôi cam kết là tác giả hoặc có quyền phát hành nội dung này';

export default function StoryFields({ form, onChange, onSelect, showDeclarations = true, selectHint = 'Bôi đen một đoạn trong bài nếu muốn AI gợi ý sửa đoạn đó' }: {
  form: StoryFormValue;
  onChange: (patch: Partial<StoryFormValue>) => void;
  onSelect?: (selection: AssistanceSelection) => void;
  showDeclarations?: boolean;
  /** Câu nhắc dưới ô nội dung khi có onSelect (mặc định nói về sửa đoạn). */
  selectHint?: string;
}) {
  const trimmed = form.content.trim();
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
  const paraCount = trimmed ? trimmed.split(/\n\s*\n/).filter(p => p.trim().length > 0).length : 0;

  return <>
    <label className="field"><span className="lbl">Tên truyện</span>
      <input className="inp pa-title-inp" maxLength={200} value={form.title} onChange={e => onChange({ title: e.target.value })} /></label>
    <div className="pa-manuscript-box">
      <label className="field"><span className="lbl">Nội dung (mỗi đoạn cách nhau một dòng trống)</span>
        <textarea className="inp pa-story-textarea" rows={13} maxLength={200_000}
          value={form.content}
          onSelect={onSelect ? e => onSelect({ snapshot: { title: form.title, content: e.currentTarget.value }, start: e.currentTarget.selectionStart, length: e.currentTarget.selectionEnd - e.currentTarget.selectionStart }) : undefined}
          onChange={e => onChange({ content: e.target.value })} /></label>
      <div className="pa-editor-foot" aria-hidden="true">
        <span><b>{wordCount}</b> từ · <b>{paraCount}</b> đoạn</span>
        {onSelect && <span>{selectHint}</span>}
      </div>
    </div>
    {showDeclarations && (
      <div className="pa-fields">
        <label className="field"><span className="lbl">Nguồn nội dung</span>
          <input className="inp" maxLength={2000} value={form.sourceDeclaration} placeholder="VD: Tự sáng tác" onChange={e => onChange({ sourceDeclaration: e.target.value })} /></label>
        <label className="pa-check" style={{ gridColumn: '1 / -1' }}>
          <input type="checkbox" checked={!!form.rightsDeclaration.trim()} onChange={e => onChange({ rightsDeclaration: e.target.checked ? RIGHTS_COMMITMENT : '' })} />
          {RIGHTS_COMMITMENT}
        </label>
      </div>
    )}
  </>;
}
