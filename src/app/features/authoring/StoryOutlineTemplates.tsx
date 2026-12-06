'use client';
import { useEffect, useRef, useState } from 'react';
import type { StoryOutlineTemplate } from '@/app/types/backendContracts';
import { storyOutlineTemplateService as service } from '@/app/services/storyOutlineTemplateService';

export default function StoryOutlineTemplates({ purpose, ageBand, onInsert }: {
  purpose: string; ageBand: string; onInsert: (text: string) => void;
}) {
  const age = /9|10/.test(ageBand) ? 10 : 8;
  const [templates, setTemplates] = useState<StoryOutlineTemplate[]>([]);
  const [selected, setSelected] = useState<StoryOutlineTemplate | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    setSelected(null); setValues({}); setPreview(''); setTemplates([]); setError('');
    void service.get(purpose, age, controller.signal).then(r => {
      if (controller.signal.aborted) return;
      if (r.success && r.data) setTemplates(r.data.items);
      else setError(r.message || 'Không tải được mẫu dàn ý.');
    });
    return () => controller.abort();
  }, [purpose, age]);

  const update = (key: string, value: string) => {
    generation.current++;
    setValues(previous => ({ ...previous, [key]: value }));
    setPreview(''); setError('');
  };
  const choose = (template: StoryOutlineTemplate) => {
    generation.current++;
    setSelected(template); setValues({}); setPreview(''); setError('');
  };
  const example = () => {
    if (!selected) return;
    generation.current++;
    setValues({ ...selected.exampleValues }); setPreview(''); setError('');
  };
  const showPreview = async () => {
    if (!selected || busy) return;
    const missing = selected.fields.find(field => field.isRequired && !values[field.key]?.trim());
    if (missing) { setError(`Hãy điền: ${missing.label}`); return; }
    const request = ++generation.current;
    setBusy(true); setError('');
    const result = await service.render(selected.id, age, values);
    if (request !== generation.current) { setBusy(false); return; }
    setBusy(false);
    if (result.success && result.data?.isPlainText) setPreview(result.data.text);
    else setError(result.message || 'Không xem trước được dàn ý.');
  };

  return <section className="pa-outline-templates" aria-label="Mẫu hỗ trợ lên dàn ý">
    <h3>Mẫu hỗ trợ lên dàn ý</h3>
    <p className="sub">Chọn một khung truyện, điền ý ngắn rồi xem trước. Chỉ chèn vào bài khi bạn xác nhận.</p>
    {error && <p className="notice err" role="alert" data-inline-notice>{error}</p>}
    <div className="pa-wrap" role="group" aria-label="Chọn mẫu dàn ý">
      {templates.map(template => <button type="button" key={template.id}
        className={`btn pa-guide-chip${selected?.id === template.id ? ' on' : ''}`}
        aria-pressed={selected?.id === template.id} onClick={() => choose(template)}>{template.title}</button>)}
    </div>
    {selected && <div className="pa-outline-form">
      <p className="sub">{selected.description} · {age <= 8 ? '6–8 tuổi' : '9–10 tuổi'}</p>
      <p className="sub">{selected.instruction}</p>
      <button type="button" className="btn btn-g" onClick={example}>Điền mẫu tham khảo</button>
      {selected.fields.map(field => <div className="pa-outline-field" key={field.key}>
        <label className="field"><span className="lbl">{field.label}{field.isRequired ? ' *' : ''}</span>
          <textarea className="inp" rows={2} maxLength={field.maxLength} value={values[field.key] ?? ''}
            placeholder={field.example} onChange={event => update(field.key, event.target.value)} />
          <small className="sub">{(values[field.key] ?? '').length}/{field.maxLength} ký tự</small>
        </label>
        <div className="pa-wrap" aria-label={`Gợi ý cho ${field.label}`}>
          {field.suggestions.map(suggestion => <button type="button" className="btn btn-g pa-outline-suggestion"
            key={suggestion} onClick={() => update(field.key, suggestion)}>{suggestion}</button>)}
        </div>
      </div>)}
      <div className="pa-actions"><button type="button" className="btn btn-s" disabled={busy}
        onClick={() => void showPreview()}>{busy ? 'Đang tạo dàn ý…' : 'Xem trước dàn ý'}</button></div>
      {preview && <div className="pa-outline-preview">
        <h4>Dàn ý câu chuyện</h4><pre>{preview}</pre>
        <div className="pa-actions"><button type="button" className="btn btn-p" onClick={() => { onInsert(preview); setPreview(''); }}>
          Chèn dàn ý vào bản thảo</button>
          <button type="button" className="btn btn-g" onClick={() => void navigator.clipboard.writeText(preview)}>Sao chép dàn ý</button>
        </div>
      </div>}
    </div>}
  </section>;
}
