'use client';
import { useEffect, useState } from 'react';
import type { ParentDraftDto, ParentSetupRequest } from '@/app/types/backendContracts';
import type { ContentCategory } from '@/app/types/childProfile';
import { GenrePicker } from '@/app/features/studio/BriefForm';
import { childProfileService } from '@/app/services/childProfileService';
import { genreGroupsFor, GENRES } from '@/app/lib/storyRules';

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
export function setupSummary(purpose: string, mode: string, language: string, genre?: string | null): string {
  return [PURPOSES.find(p => p.id === purpose)?.label ?? purpose, MODES.find(m => m.id === mode)?.short ?? mode, LANGUAGE[language] ?? language, genre || null].filter(Boolean).join(' · ');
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
export default function ParentSetupPanel({ draft, disabled, onSave }: { draft: ParentDraftDto; disabled: boolean; onSave: (value: Pick<ParentSetupRequest, 'purpose' | 'language' | 'experienceMode' | 'genre'>) => void }) {
  const [purpose, setPurpose] = useState(draft.purpose);
  const [mode, setMode] = useState(draft.story.experienceMode);
  const savedGenre = draft.story.genre ?? '';
  const [genre, setGenre] = useState(savedGenre);
  const [open, setOpen] = useState(false);
  const language = draft.story.language;
  // Thể loại theo cấu hình của bé: bỏ các danh mục bé đang bị chặn. Truyện chưa gắn bé thì hiện cả danh sách.
  const [cats, setCats] = useState<ContentCategory[]>([]);
  useEffect(() => {
    let alive = true;
    void childProfileService.getContentCategoriesCached().then(list => { if (alive) setCats(list); });
    return () => { alive = false; };
  }, []);
  const genreGroups = cats.length > 0 ? genreGroupsFor(cats, [], draft.blockedCategoryCodes ?? []) : [];
  const unchanged = purpose === draft.purpose && mode === draft.story.experienceMode && genre === savedGenre;
  return (
    <fieldset className="pa-fieldset pa-setup" disabled={disabled} aria-label="Thiết lập bài">
      <div className="pa-setup-bar">
        <span className="pa-setup-title">Thiết lập bài</span>
        <span className="pa-setup-sum">{setupSummary(draft.purpose, draft.story.experienceMode, language, savedGenre)}</span>
        <button type="button" className="btn btn-g btn-s" aria-expanded={open} onClick={() => setOpen(v => !v)}>{open ? 'Thu gọn' : 'Chỉnh sửa'}</button>
      </div>
      {open && (
        <div className="pa-setup-body">
          <Choice name="purpose" legend="Truyện này để làm gì?" note="Chọn mục đích để gợi ý câu hỏi phù hợp và để AI viết đúng giọng." value={purpose} options={PURPOSES} onChange={setPurpose} />
          <Choice name="mode" legend="Bé sẽ tiếp nhận truyện thế nào?" value={mode} options={MODES} onChange={setMode} />
          <div className="field">
            <label className="lbl" htmlFor="pa-genre">Thể loại</label>
            <GenrePicker id="pa-genre" value={genre} groups={genreGroups} fallbackGenres={GENRES} onChange={setGenre} />
            <p className="sub">{draft.childProfileId ? 'Không hiện các thể loại bé đang bị chặn trong cấu hình an toàn.' : 'Truyện giao cho nhiều bé: mỗi bé vẫn được kiểm tra theo cấu hình an toàn riêng ở bước tạo gói.'}</p>
          </div>
          <p className="sub pa-readonly">Ngôn ngữ: {LANGUAGE[language] ?? language}, theo hồ sơ của bé.</p>
          {!unchanged && (
            <div className="pa-actions">
              <button type="button" className="btn btn-g" onClick={() => { setPurpose(draft.purpose); setMode(draft.story.experienceMode); setGenre(savedGenre); }}>Hoàn tác</button>
              <button type="button" className="btn btn-s" onClick={() => { onSave({ purpose, language, experienceMode: mode, genre }); setOpen(false); }}>Lưu thiết lập</button>
            </div>
          )}
        </div>
      )}
    </fieldset>
  );
}
