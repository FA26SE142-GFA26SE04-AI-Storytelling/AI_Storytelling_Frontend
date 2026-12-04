'use client';
import { useState } from 'react';
import type { ParentDraftDto, ParentSetupRequest } from '@/app/types/backendContracts';

/** Mục đích viết: backend chỉ nhận đúng bốn giá trị này (WRITING_PURPOSE_INVALID với giá trị khác). */
export const PURPOSES: { id: string; label: string; hint: string }[] = [
  { id: 'free', label: 'Tự do', hint: 'Viết điều bạn muốn, không theo khuôn' },
  { id: 'family_memory', label: 'Kỷ niệm gia đình', hint: 'Kể lại một chuyện có thật của cả nhà' },
  { id: 'understanding', label: 'Giúp bé hiểu một điều', hint: 'Giải thích một bài học, ví dụ chia sẻ hay đánh răng' },
  { id: 'message', label: 'Gửi một lời nhắn', hint: 'Lời yêu thương hay dặn dò riêng cho bé' },
];
export const MODES: { id: string; label: string; short: string; hint: string }[] = [
  { id: 'reading', label: 'Bé đọc', short: 'Bé đọc', hint: 'Bé tự đọc chữ trên màn hình' },
  { id: 'listening', label: 'Bé nghe', short: 'Bé nghe', hint: 'Bé nghe đọc truyện. Cần chuẩn bị giọng đọc ở bước sau' },
  { id: 'combined', label: 'Vừa đọc vừa nghe', short: 'Đọc và nghe', hint: 'Chữ hiện cùng giọng đọc. Cần chuẩn bị giọng đọc ở bước sau' },
];
const LANGUAGE: Record<string, string> = { vi: 'Tiếng Việt', en: 'Tiếng Anh' };

/** Chữ tóm tắt thiết lập, dùng cho dòng thu gọn (ví dụ "Tự do · Bé đọc · Tiếng Việt"). */
export function setupSummary(purpose: string, mode: string, language: string): string {
  return [PURPOSES.find(p => p.id === purpose)?.label ?? purpose, MODES.find(m => m.id === mode)?.short ?? mode, LANGUAGE[language] ?? language].join(' · ');
}

function Choice({ name, legend, note, value, options, onChange }: {
  name: string; legend: string; note?: string; value: string; options: { id: string; label: string; hint: string }[]; onChange: (id: string) => void;
}) {
  return (
    <fieldset className="pa-choice">
      <legend>{legend}</legend>
      {note && <p className="sub">{note}</p>}
      <div className="pa-choice-grid" role="radiogroup" aria-label={legend}>
        {!options.some(o => o.id === value) && <button type="button" role="radio" aria-checked className="pa-choice-card on"><b>{value}</b></button>}
        {options.map(o => (
          <button key={o.id} type="button" role="radio" aria-checked={value === o.id} name={name} className={`pa-choice-card${value === o.id ? ' on' : ''}`} onClick={() => onChange(o.id)}>
            <b>{o.label}</b>
            <span>{o.hint}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Thiết lập bài (PATCH /parent/stories/{id}/setup): mục đích viết và cách bé tiếp nhận.
 * Mặc định thu gọn thành một dòng tóm tắt; bấm Đổi để chọn bằng thẻ có chú thích. Ngôn ngữ luôn theo hồ sơ bé nên chỉ hiển thị.
 */
export default function ParentSetupPanel({ draft, disabled, onSave }: { draft: ParentDraftDto; disabled: boolean; onSave: (value: Pick<ParentSetupRequest, 'purpose' | 'language' | 'experienceMode'>) => void }) {
  const [purpose, setPurpose] = useState(draft.purpose);
  const [mode, setMode] = useState(draft.story.experienceMode);
  const [open, setOpen] = useState(false);
  const language = draft.story.language;
  const unchanged = purpose === draft.purpose && mode === draft.story.experienceMode;
  return (
    <fieldset className="pa-fieldset pa-setup" disabled={disabled} aria-label="Thiết lập bài">
      <div className="pa-setup-bar">
        <span className="pa-setup-title">Thiết lập bài</span>
        <span className="pa-setup-sum">{setupSummary(draft.purpose, draft.story.experienceMode, language)}</span>
        <button type="button" className="btn btn-g btn-s" aria-expanded={open} onClick={() => setOpen(v => !v)}>{open ? 'Thu gọn' : 'Đổi'}</button>
      </div>
      {open && (
        <div className="pa-setup-body">
          <Choice name="purpose" legend="Truyện này để làm gì?" note="Chọn mục đích để gợi ý câu hỏi phù hợp và để AI viết đúng giọng." value={purpose} options={PURPOSES} onChange={setPurpose} />
          <Choice name="mode" legend="Bé sẽ tiếp nhận truyện thế nào?" value={mode} options={MODES} onChange={setMode} />
          <p className="sub pa-readonly">Ngôn ngữ: {LANGUAGE[language] ?? language}, theo hồ sơ của bé.</p>
          {!unchanged && (
            <div className="pa-actions">
              <button type="button" className="btn btn-g" onClick={() => { setPurpose(draft.purpose); setMode(draft.story.experienceMode); }}>Hoàn tác</button>
              <button type="button" className="btn btn-s" onClick={() => { onSave({ purpose, language, experienceMode: mode }); setOpen(false); }}>Lưu thiết lập</button>
            </div>
          )}
        </div>
      )}
    </fieldset>
  );
}
