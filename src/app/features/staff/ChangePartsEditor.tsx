'use client';

import { FINDING_SAFETY_OPTIONS } from './findingSeverity';
import { Plus, Trash2 } from 'lucide-react';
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

/**
 * Nhiều dòng "vị trí cần sửa" cho một quyết định yêu cầu chỉnh sửa: mỗi dòng có loại phần, nội dung cụ thể chọn từ gói duyệt,
 * câu trích (chỉ với chữ của cảnh) và ghi chú riêng. Dùng chung cho Duyệt truyện và Báo cáo nội dung.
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
            <fieldset className="field" disabled={disabled}>
              <legend className="lbl">Mức độ lỗi</legend>
              <div className="row st-wrap">
                {(['Minor', 'Safety'] as const).map(level => (
                  <label key={level} className="row">
                    <input type="radio" name={`severity-${row.key}`} checked={(row.severity ?? 'Minor') === level}
                      onChange={() => patch(row.key, { severity: level, safetyReasons: [] })} />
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
                        onChange={e => patch(row.key, { safetyReasons: e.target.checked
                          ? [...(row.safetyReasons ?? []), value] : row.safetyReasons?.filter(code => code !== value) })} />
                      {label}
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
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
