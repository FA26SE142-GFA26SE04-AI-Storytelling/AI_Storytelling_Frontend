'use client';
import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import type * as B from '@/app/types/backendContracts';
import { OUTLINE_GROUPS, emptyOutline, outlineError } from './outlineModel';

export default function OutlineBuilder({ outline, onSave, onClose }: { outline: B.OutlineInput; onSave: (value: B.OutlineInput) => void; onClose: () => void }) {
  const [draft, setDraft] = useState<B.OutlineInput>(() => ({ ...emptyOutline(), sections: emptyOutline().sections.map(s => outline.sections.find(v => v.supportGroup === s.supportGroup) ?? s) }));
  const [open, setOpen] = useState<string>('starting_point');
  const [attempted, setAttempted] = useState(false);
  const changed = JSON.stringify(draft.sections.flatMap(s => s.lines)) !== JSON.stringify(outline.sections.flatMap(s => s.lines));
  const error = outlineError(draft);
  const update = (group: string, lines: B.OutlineLine[]) => setDraft(previous => ({ ...previous, sections: previous.sections.map(s => s.supportGroup === group ? { ...s, lines } : s) }));
  const save = () => { setAttempted(true); if (error) return; onSave(draft); onClose(); };
  return <Dialog title="Dàn ý của bạn" onClose={onClose} wide>
    <p className="sub">Ghi vài ý cho từng phần bạn muốn AI viết. Bạn có thể sửa dàn ý trước mỗi lần nhờ AI.</p>
    <div className="ol-builder">
      {OUTLINE_GROUPS.map(([key, title, placeholder]) => {
        const section = draft.sections.find(s => s.supportGroup === key);
        const lines = section?.lines ?? [];
        return <section className="ol-group" key={key}>
          <button type="button" className="ol-group-toggle" aria-expanded={open === key} onClick={() => setOpen(open === key ? '' : key)}><b>{title}</b><span className="sub">{lines.filter(l => l.value.trim()).length} ý</span></button>
          {open === key && <div className="ol-group-body">
            {lines.map((line, i) => <div className="ol-line" key={i}>
              <label className="field">Nhãn ý<input className="inp" maxLength={201} value={line.label} placeholder="Ví dụ: Nhân vật" onChange={e => update(key, lines.map((l, n) => n === i ? { ...l, label: e.target.value } : l))} /></label>
              <label className="field">Nội dung ý<textarea className="inp" rows={2} maxLength={501} value={line.value} placeholder={placeholder} aria-describedby={`ol-count-${key}-${i}`} onChange={e => update(key, lines.map((l, n) => n === i ? { ...l, value: e.target.value } : l))} /><small id={`ol-count-${key}-${i}`} className="sub">{line.value.length}/500 ký tự</small></label>
              <button type="button" className="btn btn-g icon-only" aria-label={`Xóa ý ${i + 1} trong ${title}`} onClick={() => update(key, lines.filter((_, n) => n !== i))}><X className="ic" /></button>
            </div>)}
            <button type="button" className="btn btn-g" disabled={draft.sections.flatMap(s => s.lines).length >= 30} onClick={() => update(key, [...lines, { key: '', label: '', value: '' }])}><Plus className="ic" />Thêm ý</button>
          </div>}
        </section>;
      })}
    </div>
    {attempted && error && <p className="notice warn" role="alert" data-inline-notice>{error}</p>}
    <div className="row pa-dialog-foot"><button type="button" className="btn btn-g" onClick={onClose}>Hủy</button>{changed && <button type="button" className="btn btn-p" onClick={save}>Lưu dàn ý</button>}</div>
  </Dialog>;
}
