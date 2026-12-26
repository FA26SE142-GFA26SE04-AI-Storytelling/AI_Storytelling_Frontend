'use client';

import { FINDING_SAFETY_OPTIONS } from './findingSeverity';
import { Flag, Plus, Trash2 } from 'lucide-react';
import SafeImage from '@/app/components/SafeImage';
import Select from '@/app/components/Select';
import {
  MAX_CHANGE_PARTS,
  MAX_PART_NOTE,
  MAX_QUOTE,
  newPartDraft,
  type ChangePartConfig,
  type ChangePartDraft,
  type ChangeTargetOption,
} from './changeRequestOptions';

export interface ChangePartsEditorProps {
  rows: ChangePartDraft[];
  onChange: (rows: ChangePartDraft[]) => void;
  /** Các loại vị trí được chọn (đã lọc theo chế độ truyện). */
  configs: ChangePartConfig[];
  /** Danh sách cảnh / câu đố / từ vựng / tương tác chọn được cho một loại vị trí. */
  targetsFor: (partType: string) => ChangeTargetOption[];
  /** Số mục Chưa đạt của vòng trước tự chuyển sang, đếm vào giới hạn 50. */
  carriedCount?: number;
  disabled?: boolean;
}

const collapse = (raw: string) => raw.replace(/\s+/g, ' ').trim();

/** Chọn mức Nhẹ / An toàn và lý do an toàn của một vị trí. `group` tách nhóm radio khi ô đánh dấu và hộp thoại cùng hiện một vị trí. */
const severityFields = (row: ChangePartDraft, patch: (change: Partial<ChangePartDraft>) => void, disabled: boolean, group = 'severity') => (
  <fieldset className="field" disabled={disabled}>
    <legend className="lbl">Mức độ lỗi</legend>
    <div className="row st-wrap">
      {(['Minor', 'Safety'] as const).map(level => (
        <label key={level} className="row">
          <input type="radio" name={`${group}-${row.key}`} checked={(row.severity ?? 'Minor') === level}
            onChange={() => patch({ severity: level, safetyReasons: [] })} />
          {level === 'Minor' ? 'Nhẹ' : 'An toàn'}
        </label>
      ))}
    </div>
    {row.severity === 'Safety' && (
      <div className="field">
        <span className="lbl">Chọn ít nhất một lý do an toàn</span>
        {FINDING_SAFETY_OPTIONS.map(({ value, label }) => (
          <label key={value} className="row">
            <input type="checkbox" checked={row.safetyReasons?.includes(value) ?? false}
              onChange={e => patch({ safetyReasons: e.target.checked
                ? [...(row.safetyReasons ?? []), value] : row.safetyReasons?.filter(code => code !== value) })} />
            {label}
          </label>
        ))}
      </div>
    )}
  </fieldset>
);

/**
 * Nhiều dòng "vị trí cần sửa" cho một quyết định yêu cầu chỉnh sửa: mỗi dòng có loại phần, nội dung cụ thể chọn từ gói duyệt,
 * câu trích (chỉ với chữ của cảnh) và ghi chú riêng. Dùng trong hộp thoại Yêu cầu sửa của Duyệt truyện.
 */
export default function ChangePartsEditor({ rows, onChange, configs, targetsFor, carriedCount = 0, disabled = false }: ChangePartsEditorProps) {
  const total = rows.length + carriedCount;
  const patch = (key: string, change: Partial<ChangePartDraft>) =>
    onChange(rows.map(row => (row.key === key ? { ...row, ...change } : row)));
  const remove = (key: string) => onChange(rows.filter(row => row.key !== key));
  const add = () => onChange([...rows, newPartDraft(configs[0]?.value ?? '')]);

  return (
    <div className="st-parts" role="group" aria-label="Vị trí cần sửa">
      <span className="lbl">
        Vị trí cần sửa <span className="st-review-meta">({total}/{MAX_CHANGE_PARTS})</span>
      </span>
      {carriedCount > 0 && (
        <p className="notice" role="status" data-inline-notice>
          {carriedCount} mục Chưa đạt của vòng trước sẽ tự chuyển sang vòng này. Bạn có thể thêm vị trí mới hoặc không.
        </p>
      )}
      {rows.map((row, index) => {
        const cfg = configs.find(c => c.value === row.partType) ?? configs[0];
        const options = cfg?.requiresTarget ? targetsFor(cfg.value) : [];
        const chosen = options.find(o => o.value === row.targetId) ?? null;
        const quote = collapse(row.quote);
        const quoteMissing = !!quote && chosen?.sceneText !== undefined && !collapse(chosen.sceneText).includes(quote);
        return (
          <div className="st-part-row" key={row.key} role="group" aria-label={`Vị trí ${index + 1}`}>
            <div className="row st-wrap st-part-head">
              <b>Vị trí {index + 1}</b>
              <span className="grow" />
              <button
                type="button"
                className="btn btn-g icon-only"
                aria-label={`Xoá vị trí ${index + 1}`}
                title="Xoá vị trí này"
                disabled={disabled || (rows.length <= 1 && carriedCount === 0)}
                onClick={() => remove(row.key)}
              >
                <Trash2 className="ic" />
              </button>
            </div>
            {severityFields(row, change => patch(row.key, change), disabled)}
            <div className="field">
              <span className="lbl">Phần cần sửa</span>
              <Select<string>
                portal
                disabled={disabled}
                ariaLabel={`Phần cần sửa của vị trí ${index + 1}`}
                value={cfg?.value ?? ''}
                options={configs.map(c => ({ value: c.value, label: c.label }))}
                onChange={value => patch(row.key, { partType: value, targetId: '', quote: '' })}
              />
            </div>
            {cfg?.requiresTarget && (
              <div className="field">
                <span className="lbl">Chọn nội dung cần sửa</span>
                {options.length === 0 ? (
                  <p className="notice warn" role="status">{cfg.emptyMessage}</p>
                ) : (
                  <>
                    <Select<string>
                      portal
                      disabled={disabled}
                      ariaLabel={`Nội dung cần sửa của vị trí ${index + 1}`}
                      placeholder="Chọn…"
                      value={row.targetId}
                      options={options.map(o => ({ value: o.value, label: o.label }))}
                      onChange={value => patch(row.key, { targetId: value, quote: '' })}
                    />
                    {chosen?.images?.map((url, i) => (
                      <SafeImage loading="lazy" key={url} src={url} className="st-part-img" alt={`${chosen.previewTitle} — tranh ${i + 1}`} />
                    ))}
                    {chosen && (
                      <div className="st-quote st-change-preview" role="region" aria-label="Xem trước nội dung đã chọn">
                        <small>{chosen.previewTitle}</small>
                        <p style={{ whiteSpace: 'pre-line' }}>{chosen.previewBody}</p>
                        {chosen.previewMeta && <span className="st-review-meta">{chosen.previewMeta}</span>}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
            {cfg?.value === 'scene_text' && (
              <label className="field">
                <span className="lbl">
                  Câu trích trong cảnh (không bắt buộc) <span className="st-review-meta">({row.quote.length}/{MAX_QUOTE})</span>
                </span>
                <textarea
                  className="inp"
                  rows={2}
                  maxLength={MAX_QUOTE}
                  disabled={disabled || !chosen}
                  placeholder={chosen ? 'Dán đúng câu trong cảnh để chỉ rõ chỗ cần sửa.' : 'Chọn cảnh trước khi nhập câu trích.'}
                  value={row.quote}
                  onChange={event => patch(row.key, { quote: event.target.value })}
                />
                {quoteMissing && <small className="st-part-warn" role="status">Câu trích chưa khớp với chữ của cảnh đã chọn.</small>}
              </label>
            )}
            <label className="field">
              <span className="lbl">
                Nội dung cần sửa <span className="st-review-meta">({row.note.length}/{MAX_PART_NOTE})</span>
              </span>
              <textarea
                className="inp"
                rows={3}
                maxLength={MAX_PART_NOTE}
                disabled={disabled}
                value={row.note}
                onChange={event => patch(row.key, { note: event.target.value })}
              />
            </label>
          </div>
        );
      })}
      <div className="row st-wrap">
        <button type="button" className="btn btn-s" disabled={disabled || total >= MAX_CHANGE_PARTS} onClick={add}>
          <Plus className="ic" />Thêm vị trí
        </button>
      </div>
    </div>
  );
}

/** Ghi chú mẫu theo loại phần: bấm để điền nhanh, vẫn sửa thêm được. AI dùng ghi chú này làm chỉ dẫn khi sửa. */
const NOTE_TEMPLATES = {
  metadata: ['Tên truyện chưa phù hợp', 'Mô tả chưa đúng với nội dung truyện', 'Độ tuổi hoặc mức đọc chưa phù hợp', 'Nhãn hoặc thể loại chưa đúng', 'Bài học chưa phù hợp với truyện'],
  cover: ['Bìa không khớp nội dung truyện', 'Bìa bị lỗi hình (méo, thừa chi tiết)', 'Bìa gây sợ hoặc không phù hợp', 'Bìa mờ hoặc khó nhìn'],
  scene_text: ['Sai chính tả hoặc ngữ pháp', 'Từ ngữ chưa phù hợp độ tuổi', 'Câu quá dài, khó hiểu', 'Nội dung chưa phù hợp với trẻ'],
  scene_image: ['Tranh không khớp nội dung cảnh', 'Nhân vật không giống các cảnh khác', 'Tranh bị lỗi hình (méo, thừa chi tiết)', 'Hình ảnh gây sợ hoặc không phù hợp'],
  quiz: ['Đáp án đúng bị sai', 'Câu hỏi khó hiểu hoặc mơ hồ', 'Có nhiều lựa chọn cùng đúng', 'Câu hỏi không có trong nội dung truyện'],
  vocabulary: ['Nghĩa của từ chưa đúng', 'Giải thích khó hiểu với độ tuổi', 'Từ quá dễ hoặc quá khó', 'Từ chưa phù hợp với trẻ'],
  listening: ['Câu hỏi khó hiểu', 'Đáp án hoặc lời phản hồi chưa đúng', 'Tranh đáp án không khớp', 'Không khớp nội dung đoạn truyện'],
} as const;

const addTemplate = (note: string, text: string) =>
  note.includes(text) ? note : [note.trim(), text].filter(Boolean).join('; ').slice(0, MAX_PART_NOTE);

/** Id của ô đánh dấu, để phần tóm tắt cuộn tới đúng chỗ. */
export const markAnchorId = (partType: string, targetId = '') => `mark-${partType}-${targetId || 'all'}`;

/**
 * Đánh dấu lỗi ngay lúc đang xem / nghe: ghi chú và mức độ lỗi. Duyệt truyện điền sẵn các mục này vào hộp Yêu cầu sửa;
 * Báo cáo nội dung gửi thẳng. Thông tin chung và ảnh bìa không có `targetId`.
 */
export function PartMarker({ partType, targetId: partId, label, marks, onChange, disabled }: {
  partType: keyof typeof NOTE_TEMPLATES;
  targetId?: number;
  label: string;
  marks: ChangePartDraft[];
  onChange: (next: ChangePartDraft[]) => void;
  disabled: boolean;
}) {
  const targetId = partId == null ? '' : String(partId);
  const same = (m: ChangePartDraft) => m.partType === partType && m.targetId === targetId;
  const mine = marks.filter(same);
  return (
    <div className="st-mark" id={markAnchorId(partType, targetId)}>
      <button
        type="button"
        className="btn btn-g st-mark-btn"
        aria-pressed={mine.length > 0}
        disabled={disabled}
        onClick={() => onChange(mine.length > 0 ? marks.filter(m => !same(m)) : [...marks, newPartDraft(partType, targetId)])}
      >
        <Flag className="ic" aria-hidden="true" />
        {mine.length > 0 ? <>Đã đánh dấu <span className="sr-only">{label} </span>· Bấm để bỏ</> : `Đánh dấu lỗi ${label}`}
      </button>
      {mine.map(mark => (
        <div key={mark.key} className="st-mark-note">
          <div className="row st-wrap" role="group" aria-label={`Ghi chú mẫu cho ${label}`}>
            {NOTE_TEMPLATES[partType].map(text => (
              <button
                key={text}
                type="button"
                className="btn btn-s"
                aria-pressed={mark.note.includes(text)}
                disabled={disabled}
                onClick={() => onChange(marks.map(m => (m.key === mark.key ? { ...m, note: addTemplate(m.note, text) } : m)))}
              >
                {text}
              </button>
            ))}
          </div>
          <textarea
            className="inp"
            rows={2}
            maxLength={MAX_PART_NOTE}
            disabled={disabled}
            aria-label={`Nội dung cần sửa của ${label}`}
            placeholder="Chọn ghi chú mẫu hoặc tự ghi chỗ cần sửa…"
            value={mark.note}
            onChange={e => onChange(marks.map(m => (m.key === mark.key ? { ...m, note: e.target.value } : m)))}
          />
          {severityFields(mark, change => onChange(marks.map(m => (m.key === mark.key ? { ...m, ...change } : m))), disabled, 'mark-severity')}
        </div>
      ))}
    </div>
  );
}
