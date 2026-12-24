'use client';

import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { showToast } from '@/app/lib/toast';
import { parentCommunityService } from '@/app/services/parentCommunityService';

/** Phần giới thiệu người đọc thấy trong thư viện. Nơi gọi đặt `key` theo bản đã lưu để ô nhập nhận bản mới. */
export default function ShareDescription({ storyId, description, disabled, onSaved, onDirty }: {
  storyId: number;
  description: string;
  disabled: boolean;
  onSaved: () => void;
  onDirty: (dirty: boolean) => void;
}) {
  const [saved, setSaved] = useState(description);
  const [text, setText] = useState(description);
  const [saving, setSaving] = useState(false);
  const dirty = text !== saved;
  useEffect(() => { onDirty(dirty); return () => onDirty(false); }, [dirty, onDirty]);

  const save = async () => {
    if (saving || !dirty || !text.trim()) return;
    setSaving(true);
    const r = await parentCommunityService.updateDescription(storyId, text.trim());
    setSaving(false);
    showToast(r.success ? 'Đã lưu phần giới thiệu.' : r.message, r.success ? 'ok' : 'err');
    if (!r.success) return;
    setSaved(text.trim()); setText(text.trim());
    onSaved();
  };

  return <section className="pa-card" aria-label="Phần giới thiệu">
    <label className="field"><span className="lbl">Giới thiệu truyện</span>
      <textarea className="inp" rows={3} maxLength={1000} aria-label="Giới thiệu truyện" value={text} disabled={disabled || saving} onChange={(e) => setText(e.target.value)} />
    </label>
    {dirty && <div className="pa-actions"><button type="button" className="btn btn-s" disabled={disabled || saving || !text.trim()} onClick={() => void save()}><Save className="ic" />{saving ? 'Đang lưu…' : 'Lưu giới thiệu'}</button></div>}
  </section>;
}
