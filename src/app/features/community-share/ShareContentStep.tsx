'use client';

import { useEffect, useRef, useState } from 'react';
import { Save } from 'lucide-react';
import StoryFields, { type StoryFormValue } from '@/app/features/authoring/StoryFields';
import CreatorContentCheck from '@/app/features/staff/CreatorContentCheck';
import { showToast } from '@/app/lib/toast';
import { creatorService, newOperationId } from '@/app/services/creatorService';
import { parentCommunityService } from '@/app/services/parentCommunityService';
import type { CreatorDraft, CreatorVersion } from '@/app/types/creator';
import type { PersonalInfoReport } from '@/app/types/parentCommunity';
import PersonalInfoNotice from './PersonalInfoNotice';

const formOf = (v: CreatorVersion): StoryFormValue => ({ title: v.title, content: v.content, sourceDeclaration: v.sourceDeclaration, rightsDeclaration: v.rightsDeclaration });
const missingOf = (v: CreatorVersion) => [
  !v.title.trim() && 'tên truyện', !v.content.trim() && 'nội dung',
  !v.sourceDeclaration.trim() && 'nguồn nội dung', !v.rightsDeclaration.trim() && 'cam kết quyền',
].filter((x): x is string => !!x);

/** Bước 1: sửa và lưu nội dung bản chia sẻ, xem tên riêng còn sót, kiểm tra an toàn rồi chốt. */
export default function ShareContentStep({ draft, disabled, onSaved, onConfirmed, onDirty }: {
  draft: CreatorDraft;
  disabled: boolean;
  onSaved: () => void;
  onConfirmed: (status: string) => void;
  onDirty?: (dirty: boolean) => void;
}) {
  const versionId = draft.selectedVersionId;
  const [saved, setSaved] = useState<CreatorVersion | null>(null);
  const [form, setForm] = useState<StoryFormValue | null>(null);
  const [info, setInfo] = useState<PersonalInfoReport | null>(null);
  const [error, setError] = useState('');
  const [infoError, setInfoError] = useState('');
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const operation = useRef<{ key: string; id: string } | null>(null);
  const dirty = !!saved && !!form && JSON.stringify(form) !== JSON.stringify(formOf(saved));
  // Vừa lưu xong mà trang chưa tải lại: bản đang giữ mới hơn bản trang biết (mã phiên bản luôn tăng).
  const ahead = !!saved && !!versionId && saved.versionId > versionId;
  // Truyện vừa có bản mới từ nơi khác trong lúc đang sửa: giữ chữ đang gõ, backend sẽ từ chối lưu đè.
  const stale = !!saved && !ahead && saved.versionId !== versionId;

  useEffect(() => { onDirty?.(dirty); return () => onDirty?.(false); }, [dirty, onDirty]);

  const savedId = saved?.versionId;
  useEffect(() => {
    if (!versionId || savedId === versionId || ahead || dirty) return;
    let alive = true;
    void creatorService.version(draft.storyId, versionId).then((r) => {
      if (!alive) return;
      if (r.ok && r.data) { setSaved(r.data); setForm(formOf(r.data)); setError(''); } else setError(r.message);
    });
    return () => { alive = false; };
  }, [draft.storyId, versionId, savedId, ahead, dirty, attempt]);

  useEffect(() => {
    if (!versionId) return;
    let alive = true;
    setInfo(null); setInfoError('');
    void parentCommunityService.personalInfo(draft.storyId).then((r) => {
      if (!alive) return;
      if (r.success && r.data) setInfo(r.data); else setInfoError(r.message);
    });
    return () => { alive = false; };
  }, [draft.storyId, versionId, draft.description, attempt]);

  const save = async () => {
    if (saving || !form || !saved || !dirty) return;
    const key = JSON.stringify([saved.versionId, form]);
    if (operation.current?.key !== key) operation.current = { key, id: newOperationId('share-save') };
    setSaving(true);
    const r = await creatorService.save(draft.storyId, operation.current.id, draft.revisionToken, saved.versionId, form);
    setSaving(false);
    if (!r.ok || !r.data) { showToast(r.message, 'err'); return; }
    setSaved(r.data.version); setForm(formOf(r.data.version));
    showToast('Đã lưu nội dung.');
    onSaved();
  };

  if (error && !form) return <div className="notice err" role="alert" data-inline-notice>{error} <button type="button" className="btn btn-s" onClick={() => setAttempt((n) => n + 1)}>Thử lại</button></div>;
  if (!form || !saved) return <p className="sub" role="status">Đang mở nội dung…</p>;
  const current = info?.storyVersionId === versionId ? info : null;
  const blocked = dirty || stale || ahead || !current || current.hasContactInfo;
  return <>
    <section className="pa-card" aria-label="Nội dung truyện">
      <fieldset className="pa-fieldset" disabled={disabled || saving || checking}>
        <StoryFields form={form} onChange={(patch) => setForm((f) => (f ? { ...f, ...patch } : f))} />
      </fieldset>
      {stale && <p className="notice warn" role="status" data-inline-notice>Truyện vừa có bản mới từ nơi khác. Hãy chép lại phần đang sửa rồi tải lại trang.</p>}
      {dirty && <div className="pa-actions"><button type="button" className="btn btn-p push" disabled={disabled || saving || stale || ahead || !form.title.trim() || !form.content.trim()} onClick={() => void save()}><Save className="ic" />{saving ? 'Đang lưu…' : 'Lưu nội dung'}</button></div>}
      {current && <PersonalInfoNotice report={current} texts={{ title: saved.title, description: draft.description, content: saved.content }} />}
      {!current && (infoError || error) && <div className="notice err" role="alert" data-inline-notice>{infoError || error} <button type="button" className="btn btn-s" onClick={() => { setError(''); setAttempt((n) => n + 1); }}>Thử lại</button></div>}
    </section>
    <p className="notice" data-inline-notice>Tạo tranh và giọng đọc dùng 1 lượt AI của bạn.</p>
    {dirty && <p className="sub" role="status">Lưu nội dung trước khi kiểm tra và chốt.</p>}
    <CreatorContentCheck key={versionId} draft={draft} disabled={disabled || blocked} missing={missingOf(saved)} stepNo={1} storyContent={saved.content}
      onWorkingChange={setChecking} onConfirmed={onConfirmed} />
  </>;
}
