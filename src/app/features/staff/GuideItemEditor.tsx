'use client';
import { useState } from 'react';
import type { AuthoringGuide, GuidePlaceholder } from '@/app/types/backendContracts';
import type { UpsertGuideItemRequest } from '@/app/types/authoringGuideManagement';
export const GUIDE_GROUPS = { starting_point:'Bắt đầu', opening:'Mở đầu', events:'Diễn biến', emotion:'Cảm xúc', dialogue:'Hội thoại', transition:'Chuyển đoạn', ending:'Kết thúc' };
export const GUIDE_PURPOSES = { free:'Viết tự do', family_memory:'Kỷ niệm gia đình', understanding:'Giúp con hiểu', message:'Lời nhắn' };
export const PLACEHOLDER_LABEL_MAX = 100;
export const PLACEHOLDER_HINT_MAX = 200;

export function extractTemplateKeys(templateText: string | null): string[] {
  if (!templateText) return [];
  const matches = templateText.matchAll(/\{\{([a-z_]+)\}\}/g);
  const keys: string[] = [];
  const seen = new Set<string>();
  for (const m of matches) {
    const key = m[1];
    if (!seen.has(key)) {
      seen.add(key);
      keys.push(key);
    }
  }
  return keys;
}

export function mergePlaceholders(prev: GuidePlaceholder[], templateText: string | null): GuidePlaceholder[] {
  const keys = extractTemplateKeys(templateText);
  const prevMap = new Map((prev ?? []).map(p => [p.key, p]));
  return keys.map(key => prevMap.get(key) ?? { key, label: null, hint: null });
}

export function validatePlaceholders(list: GuidePlaceholder[]): string | null {
  for (const p of list) {
    const trimmedLabel = p.label?.trim() ?? '';
    if (!trimmedLabel) {
      return `Nhập nhãn cho biến {{${p.key}}}.`;
    }
    if (trimmedLabel.length > PLACEHOLDER_LABEL_MAX) {
      return `Nhãn của biến {{${p.key}}} tối đa ${PLACEHOLDER_LABEL_MAX} ký tự.`;
    }
    const trimmedHint = p.hint?.trim();
    if (trimmedHint && trimmedHint.length > PLACEHOLDER_HINT_MAX) {
      return `Gợi ý của biến {{${p.key}}} tối đa ${PLACEHOLDER_HINT_MAX} ký tự.`;
    }
  }
  return null;
}

export function toPlaceholderPayload(list: GuidePlaceholder[]): GuidePlaceholder[] {
  return list.map(p => ({
    key: p.key,
    label: (p.label ?? '').trim(),
    hint: p.hint?.trim() || null,
  }));
}

const blank: AuthoringGuide = { id:'', audienceRole:'Parent', purposes:['free'], supportGroup:'starting_point', itemType:'question', title:'', instruction:'', example:null, templateText:null, placeholderDefinitions:[], order:0 };

/**
 * Form một hướng dẫn, chia 3 phần: Nội dung / Hiển thị / Mẫu điền. Mã hướng dẫn do hệ thống tự sinh (nằm trong "Nâng cao");
 * thứ tự không nhập tay: mục mới nằm cuối nhóm, muốn đổi chỗ dùng nút Lên/Xuống ở danh sách.
 */
export default function GuideItemEditor({ item, disabled, makeId, orderFor, countIn, initialGroup, onSave, onDirty }: {
  item?: AuthoringGuide; disabled:boolean;
  /** Sinh mã gợi ý theo nhóm và loại (chỉ dùng khi thêm mới). */
  makeId?: (group: string, type: string) => string;
  /** Thứ tự cho mục mới trong một nhóm (cuối nhóm). */
  orderFor?: (group: string) => number;
  /** Số mục hiện có của nhóm, để báo vị trí của mục mới. */
  countIn?: (group: string) => number;
  /** Nhóm chọn sẵn khi thêm mới từ nút + của một nhóm. */
  initialGroup?: string;
  onSave:(id:string, value:Omit<UpsertGuideItemRequest,'revisionToken'>)=>void; onDirty:()=>void;
}) {
  const [initial] = useState<AuthoringGuide>(() => item ?? { ...blank, supportGroup: initialGroup ?? blank.supportGroup, id: makeId?.(initialGroup ?? blank.supportGroup, blank.itemType) ?? '', order: orderFor?.(initialGroup ?? blank.supportGroup) ?? 1 });
  const [form, setForm] = useState(initial);
  const [idTouched, setIdTouched] = useState(false);
  const set = (value: Partial<AuthoringGuide>) => {
    onDirty();
    setForm(f => {
      const next = { ...f, ...value };
      if ('templateText' in value || 'itemType' in value) {
        next.placeholderDefinitions = next.itemType === 'template'
          ? mergePlaceholders(f.placeholderDefinitions, next.templateText)
          : [];
      }
      if (!item && orderFor && 'supportGroup' in value) next.order = orderFor(next.supportGroup);
      if (!item && !idTouched && makeId && ('supportGroup' in value || 'itemType' in value)) {
        next.id = makeId(next.supportGroup, next.itemType);
      }
      return next;
    });
  };
  const changed = JSON.stringify(form) !== JSON.stringify(initial);
  const placeholderError = validatePlaceholders(form.placeholderDefinitions);
  const idOk = /^[A-Za-z0-9_-]{1,100}$/.test(form.id);
  const valid = idOk && form.title.trim() && form.instruction.trim() && form.purposes.length && (form.itemType !== 'template' || form.templateText?.trim()) && (form.itemType !== 'template' || placeholderError === null);
  const save = () => {
    const { id, audienceRole: _audience, ...value } = form;
    void _audience;
    onSave(id, {
      ...value,
      templateText: form.itemType === 'template' ? form.templateText : null,
      placeholderDefinitions: form.itemType === 'template' ? toPlaceholderPayload(form.placeholderDefinitions) : [],
    });
  };
  return <fieldset className="st-guide-form gd-form" disabled={disabled}>
    <section className="gd-form-sec" aria-label="Nội dung">
      <h4>Nội dung</h4>
      <label className="field">Tiêu đề<input className="inp" value={form.title} onChange={e => set({title:e.target.value})}/></label>
      <label className="field">Lời hướng dẫn<textarea className="inp" rows={3} value={form.instruction} onChange={e => set({instruction:e.target.value})}/></label>
      <label className="field">Ví dụ (không bắt buộc)<textarea className="inp" value={form.example ?? ''} onChange={e => set({example:e.target.value || null})}/></label>
    </section>
    <section className="gd-form-sec" aria-label="Hiển thị">
      <h4>Hiển thị cho phụ huynh</h4>
      <div className="st-form">
        <label className="field">Nhóm<select className="inp" value={form.supportGroup} onChange={e => set({supportGroup:e.target.value})}>{Object.entries(GUIDE_GROUPS).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label className="field">Loại<select className="inp" value={form.itemType} onChange={e => set({itemType:e.target.value})}><option value="question">Câu hỏi gợi ý</option><option value="template">Mẫu điền</option></select></label>
      </div>
      {!item && countIn && <p className="sub">Mục mới sẽ nằm cuối nhóm {GUIDE_GROUPS[form.supportGroup as keyof typeof GUIDE_GROUPS]}, ở vị trí thứ {countIn(form.supportGroup) + 1}. Đổi chỗ sau bằng nút Lên/Xuống.</p>}
      <div className="gd-purposes" role="group" aria-label="Dùng cho mục đích">{Object.entries(GUIDE_PURPOSES).map(([id,label]) => <label key={id} className="gd-check"><input type="checkbox" checked={form.purposes.includes(id)} onChange={e => set({purposes:e.target.checked ? [...form.purposes,id] : form.purposes.filter(p => p !== id)})}/>{label}</label>)}</div>
      {!form.purposes.length && <p className="notice warn">Chọn ít nhất một mục đích.</p>}
    </section>
    {form.itemType === 'template' && (
      <section className="gd-form-sec" aria-label="Mẫu điền">
        <h4>Mẫu điền</h4>
        <label className="field">Câu mẫu (chỗ trống dạng {'{{ten_bien}}'})<textarea className="inp" rows={4} value={form.templateText ?? ''} onChange={e => set({templateText:e.target.value})}/></label>
        {form.placeholderDefinitions.length === 0 ? (
          <p className="sub">Chưa có biến nào. Dùng dạng {'{{ten_bien}}'} trong mẫu để thêm biến.</p>
        ) : (
          <div className="st-vars">
            {form.placeholderDefinitions.map(p => (
              <div key={p.key} className="st-var">
                <span className="st-var-key">{`{{${p.key}}}`}</span>
                <label className="field">Nhãn (bắt buộc)<input className="inp" value={p.label ?? ''} onChange={e => set({ placeholderDefinitions: form.placeholderDefinitions.map(x => x.key === p.key ? { ...x, label: e.target.value } : x) })} /></label>
                <label className="field">Gợi ý (tuỳ chọn)<input className="inp" value={p.hint ?? ''} onChange={e => set({ placeholderDefinitions: form.placeholderDefinitions.map(x => x.key === p.key ? { ...x, hint: e.target.value } : x) })} /></label>
              </div>
            ))}
          </div>
        )}
        {placeholderError && <p className="notice err">{placeholderError}</p>}
      </section>
    )}
    <details className="gd-adv">
      <summary>Nâng cao</summary>
      <label className="field">Mã hướng dẫn {item ? '(không đổi được)' : '(tự sinh, chỉ sửa khi cần)'}<input className="inp" value={form.id} disabled={!!item} maxLength={100} onChange={e => { setIdTouched(true); set({id:e.target.value}); }}/></label>
      {!idOk && <p className="notice err">Mã chỉ gồm chữ, số, gạch dưới hoặc gạch ngang (tối đa 100 ký tự).</p>}
    </details>
    {changed && <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn btn-p" disabled={!valid} onClick={save}>Lưu</button></div>}
  </fieldset>;
}
