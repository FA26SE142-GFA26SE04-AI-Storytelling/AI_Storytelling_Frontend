'use client';
import '@/app/styles/features/staff/moderator-workspaces.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { roadmapTemplateService as service } from '@/app/services/roadmapTemplateService';
import { staffService } from '@/app/services/staffService';
import type * as B from '@/app/types/backendContracts';
import { useAuth } from '@/app/context/AuthContext';
import type { ApiResponse } from '@/app/types/auth';
import Dialog from '@/app/components/Dialog';
import IconButton from '@/app/components/IconButton';
import Select from '@/app/components/Select';
import InfoTip from '@/app/components/InfoTip';
import { coverFor } from '@/app/lib/storyView';
import { confirmDialog } from '@/app/lib/confirm';
import { readingLevelInfo } from '@/app/lib/guardian';
import { LISTENING_TYPE_LABELS } from '@/app/types/aiStory';
import { ArrowDown, ArrowLeft, ArrowUp, Archive, BookOpen, Check, ChevronLeft, ChevronRight, CircleAlert, Copy, Hourglass, PencilLine, Plus, RefreshCw, Save, Send, Trash2, Undo2, UserX, X } from 'lucide-react';
import RoadmapStoryPicker from './RoadmapStoryPicker';
import { AccessNotice, useAccess } from './staffAccess';
import { fmt } from './ui';

const blank = (): B.SaveRoadmapRequestDto => ({ name: '', description: null, ageBand: '6-8', categoryIds: [], readingLevelMin: 1, readingLevelMax: 3, defaultDaysPerStory: 3, targetAge: 6, domain: null, skillCodes: [], outcomeGoal: null });
// Published / Archived đã có khu riêng ("Đang phát hành", "Lưu trữ") ở thanh phân khu nên không lặp lại ở đây.
const GROUPS: { id: B.RoadmapListGroupName; label: string }[] = [
  { id: 'Drafts', label: 'Bản nháp' }, { id: 'Pending', label: 'Chờ duyệt' }, { id: 'Orphaned', label: 'Cần tiếp quản' },
];
const GROUP_HINTS: Record<string, string> = {
  Drafts: 'Lộ trình bạn đang soạn, chưa gửi duyệt.',
  Pending: 'Lộ trình bạn đã gửi, đang chờ kiểm duyệt viên khác duyệt.',
  Orphaned: 'Bản nháp của kiểm duyệt viên đã ngừng hoạt động. Nhân bản để soạn tiếp.',
};
const STATUS: Record<string, [string, string]> = {
  Draft: ['Bản nháp', 'draft'], PendingReview: ['Đang chờ duyệt', 'wait'], Published: ['Đang công khai', 'ok'], Archived: ['Đã lưu trữ', 'draft'],
  ChangesRequested: ['Cần sửa', 'flag'], Rejected: ['Bị từ chối', 'flag'],
};
const statusOf = (s: string) => STATUS[s] ?? ['Khác', 'draft'];
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const LEVELS = range(1, 5);
const DAYS = range(1, 30);
const DAY_CHOICES = [2, 3, 5, 7];
/** Mức cao nhất Admin đặt được (Roadmap_MaxCategories); Backend kiểm giới hạn đang áp dụng khi lưu. */
const MAX_CATEGORIES = 10;

/** Phân khu Soạn lộ trình (chỉ Moderator): group Drafts, Pending, Orphaned, two-step save và dirty guard. */
export default function RoadmapAuthoringWorkspace({
  pendingDraftId,
  onConsumedDraft,
  onDirtyChange,
}: {
  pendingDraftId: number | null;
  onConsumedDraft: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { user } = useAuth();
  const access = useAccess('template.roadmap.author');
  const moderator = access.state === 'Allowed';
  const [group, setGroup] = useState<B.RoadmapListGroupName>('Drafts');
  const [page, setPage] = useState(1);
  const [list, setList] = useState<B.PagedResult<B.RoadmapListItemDto> | null>(null);
  const [detail, setDetail] = useState<B.RoadmapDetailDto | null>(null);
  const [form, setForm] = useState<B.SaveRoadmapRequestDto | null>(null);
  const [items, setItems] = useState<B.RoadmapItemInputDto[]>([]);
  const [categories, setCategories] = useState<{ id: number; displayName: string }[]>([]);
  const [catalog, setCatalog] = useState<B.RoadmapSkillCatalogDto | null>(null);
  const [picking, setPicking] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [uncertainCreate, setUncertainCreate] = useState(false);
  const [revision, setRevision] = useState(0);
  const [titles, setTitles] = useState<Record<number, { title: string; level: number | null; eligible: boolean; cover?: string | null }>>({});
  const [base, setBase] = useState<string | null>(null);
  const snapshot = (f: B.SaveRoadmapRequestDto | null, l: B.RoadmapItemInputDto[]) => JSON.stringify({ f, l });
  const scope = useRef(Symbol());
  const reopen = useRef<number | null>(pendingDraftId);
  const openRef = useRef<(id: number) => Promise<void>>(async () => {});
  const reload = useCallback(() => setRevision(v => v + 1), []);

  useEffect(() => {
    if (pendingDraftId == null) return;
    reopen.current = pendingDraftId;
    onConsumedDraft();
    if (group === 'Drafts') reload();
    else { setPage(1); setGroup('Drafts'); }
  }, [pendingDraftId, group, onConsumedDraft, reload]);

  useEffect(() => {
    const controller = new AbortController(); let alive = true;
    scope.current = Symbol(); setDetail(null); setForm(null); setList(null);
    void service.list(group, page, controller.signal).then(r => {
      if (!alive) return;
      setList(r.data); if (!r.success) setNote(r.message);
      if (reopen.current !== null) { const id = reopen.current; reopen.current = null; void openRef.current(id); }
    });
    void staffService.categories().then(r => { if (alive) setCategories(r.data ?? []); });
    return () => { alive = false; scope.current = Symbol(); controller.abort(); };
  }, [group, page, revision, user?.id]);

  useEffect(() => {
    if (!form?.targetAge) { setCatalog(null); return; }
    const controller = new AbortController();
    void service.skills(form.targetAge, controller.signal).then(r => {
      if (!controller.signal.aborted) setCatalog(r.success ? r.data : null);
    });
    return () => controller.abort();
  }, [form?.targetAge]);

  const open = async (id: number) => {
    const run = Symbol(); scope.current = run; setNote(''); setBusy(true);
    const r = await service.get(id);
    if (scope.current !== run) return;
    setBusy(false);
    if (!r.success || !r.data) { setNote(r.message); return; }
    const d = r.data; const nextItems = d.stories.slice().sort((a, b) => a.position - b.position).map(s => ({ storyId: s.storyId, days: s.days, phase: s.phase ?? null, focusInteractionType: s.focusInteractionType ?? null }));
    const nextForm: B.SaveRoadmapRequestDto = { name: d.name, description: d.description, ageBand: d.ageBand, categoryIds: d.categories.map(c => c.id), readingLevelMin: d.readingLevelMin, readingLevelMax: d.readingLevelMax, defaultDaysPerStory: d.defaultDaysPerStory, targetAge: d.targetAge ?? (d.ageBand === '9-10' ? 9 : 6), domain: d.domain?.code ?? null, skillCodes: d.skills?.map(s => s.code) ?? [], outcomeGoal: d.outcomeGoal ?? null };
    setTitles(t => ({ ...t, ...Object.fromEntries(d.stories.map(s => [s.storyId, { title: s.title ?? `Truyện #${s.storyId}`, level: s.readingLevel, eligible: s.isEligible && !d.retiredStoryIds.includes(s.storyId), cover: s.coverImageUrl ?? null }])) }));
    setDetail(d); setItems(nextItems); setForm(nextForm); setBase(snapshot(nextForm, nextItems));
  };
  useEffect(() => { openRef.current = open; });

  const thenOpen = (id: number, nextGroup: B.RoadmapListGroupName) => { reopen.current = id; setPage(1); if (group === nextGroup) reload(); else setGroup(nextGroup); };
  const dirty = !detail || snapshot(form, items) !== base;
  const writable = moderator && (!detail || detail.isMine && detail.status === 'Draft');
  const hasUnsavedNavigationRisk = writable && (detail ? dirty : !!form && !!(form.name.trim() || form.description || form.categoryIds.length > 0 || items.length > 0));
  useEffect(() => { onDirtyChange(hasUnsavedNavigationRisk); }, [hasUnsavedNavigationRisk, onDirtyChange]);

  const guardDirty = async () => !hasUnsavedNavigationRisk || await confirmDialog('Bạn có thay đổi lộ trình chưa lưu. Tiếp tục và bỏ thay đổi?');
  const startNew = async () => { if (!(await guardDirty())) return; scope.current = Symbol(); setDetail(null); setItems([]); setForm(blank()); setBase(null); setNote(''); };

  const act = async <T,>(fn: () => Promise<ApiResponse<T>>, after?: (data: T) => void) => {
    if (busy) return false;
    const run = scope.current; setBusy(true); const r = await fn();
    if (scope.current !== run) return false;
    setBusy(false); setNote(r.message || (r.success ? 'Đã cập nhật.' : 'Thao tác chưa hoàn tất.'));
    if (r.success) { if (after && r.data) after(r.data); else reload(); }
    return r.success;
  };

  const save = async () => {
    if (!form || busy || uncertainCreate) return;
    const run = scope.current; setBusy(true); setNote('');
    const r = detail ? await service.update(detail.id, form) : await service.create(form);
    if (scope.current !== run) return;
    if (!r.success || !r.data) {
      setBusy(false);
      if (!detail && r.status === 0) { setUncertainCreate(true); setNote('Chưa rõ lộ trình đã được tạo. Tải lại danh sách để kiểm tra trước khi tạo thêm.'); }
      else setNote(r.message);
      return;
    }
    setDetail(r.data);
    const saved = await service.items(r.data.id, items);
    if (scope.current !== run) return;
    setBusy(false); setNote(saved.message || (saved.success ? 'Đã lưu lộ trình.' : 'Đã lưu thông tin chung; chưa lưu được danh sách truyện. Hãy thử lưu lại.'));
    if (saved.success && saved.data) { setDetail(saved.data); setBase(snapshot(form, items)); }
  };

  const missing = form ? [!form.name.trim() && 'tên lộ trình', !form.categoryIds.length && 'chủ đề', form.readingLevelMin > form.readingLevelMax && 'mức đọc "từ" phải nhỏ hơn "đến"', !form.targetAge && 'tuổi mục tiêu', !form.domain && 'lĩnh vực kỹ năng', !form.skillCodes?.length && 'kỹ năng mục tiêu'].filter(Boolean) as string[] : [];
  const move = (index: number, delta: number) => { const next = [...items]; const target = index + delta; if (target < 0 || target >= next.length) return; [next[index], next[target]] = [next[target], next[index]]; setItems(next); };
  const set = (patch: Partial<B.SaveRoadmapRequestDto>) => form && setForm({ ...form, ...patch });

  const leaveDetail = () => void guardDirty().then(ok => { if (ok) { scope.current = Symbol(); setDetail(null); setForm(null); setNote(''); } });

  return <section className="ws dock mod-ws-single">
    <div className="pane st-page mod-shell mod-shell-cards rt-author" role="region" aria-label="Soạn lộ trình mẫu">
      <header className="mod-head">
        <div className="mod-head-text"><h1 className="display">Soạn lộ trình mẫu</h1></div>
        <div className="mod-head-actions">
          {uncertainCreate && <button className="btn btn-s" onClick={() => { setUncertainCreate(false); reload(); }}><RefreshCw className="ic" />Tải lại để kiểm tra</button>}
          {moderator && <button className="btn btn-p" disabled={busy || uncertainCreate} onClick={() => void startNew()}><Plus className="ic" />Tạo lộ trình mới</button>}
          <button type="button" className="btn btn-g" disabled={busy} aria-label="Tải lại danh sách" onClick={() => void guardDirty().then(ok => { if (ok) reload(); })}><RefreshCw className="ic" />Tải lại</button>
        </div>
      </header>
      {note && <div className="notice mod-banner" role="status">{note}</div>}
      <AccessNotice access={access} />

      {form ? <div className="rt-detail">
        <button type="button" className="btn btn-s mod-detail-back" onClick={leaveDetail}><ArrowLeft className="ic" aria-hidden="true" />Quay lại danh sách</button>
        <section className="st-card rt-editor">
        <header className="rt-head">
          <h3 className="display">{form.name.trim() || (detail ? 'Lộ trình chưa đặt tên' : 'Lộ trình mới')}</h3>
          {detail && <span className={`pill ${statusOf(detail.status)[1]}`}>{statusOf(detail.status)[0]}</span>}
          {detail && !detail.isMine && <span className="pill draft">Của {detail.createdByName ?? 'Kiểm duyệt viên khác'}</span>}
        </header>
        {detail && !writable && <p className="notice">{!moderator ? 'Bạn đang xem lộ trình, chưa sửa được.' : !detail.isMine ? 'Lộ trình của kiểm duyệt viên khác: bạn chỉ xem được.' : detail.status === 'PendingReview' ? 'Đang chờ duyệt nên chưa sửa được. Muốn sửa, hãy rút yêu cầu duyệt.' : detail.status === 'Published' ? 'Đang công khai nên không sửa trực tiếp được. Muốn sửa, hãy nhân bản.' : 'Lộ trình này không còn sửa được.'}</p>}
        <fieldset className="rt-body" disabled={!writable || busy}>
          <section className="rt-step">
            <h4><span className="rt-num">1</span>Thông tin chung</h4>
            <label className="field"><span className="lbl">Tên lộ trình <em className="rt-req">*</em></span><input className="inp" maxLength={200} value={form.name} onChange={e => set({ name: e.target.value })} placeholder="Ví dụ: Khám phá thiên nhiên cho bé 6–8 tuổi" /></label>
            <label className="field"><span className="lbl">Mô tả ngắn</span><textarea className="inp" rows={2} maxLength={2000} value={form.description ?? ''} onChange={e => set({ description: e.target.value || null })} /></label>
            <div className="rt-grid">
              <label className="field"><span className="lbl">Tuổi mục tiêu <InfoTip text="Tuổi của bé mà lộ trình hướng tới (6–10). Chỉ thêm được truyện phù hợp với nhóm tuổi này và dùng để lấy lĩnh vực, kỹ năng phù hợp." /></span><select className="inp" value={form.targetAge ?? ''} onChange={e => { const age = Number(e.target.value); set({ targetAge: age, ageBand: age <= 8 ? '6-8' : '9-10', domain: null, skillCodes: [] }); }}>{[6, 7, 8, 9, 10].map(age => <option key={age} value={age}>{age} tuổi</option>)}</select></label>
              {form.targetAge != null && <label className="field"><span className="lbl">Lĩnh vực kỹ năng</span><select className="inp" value={form.domain ?? ''} onChange={e => set({ domain: e.target.value || null, skillCodes: [] })}><option value="">Chọn lĩnh vực</option>{catalog?.domains.map(d => <option key={d.code} value={d.code}>{d.name}</option>)}</select></label>}
              {form.domain && <div className="field"><span className="lbl">Kỹ năng mục tiêu</span><div className="rt-skill-options">{(catalog?.domains.find(d => d.code === form.domain)?.skills ?? []).map(skill => <label key={skill.code} className="rt-skill-option"><input type="checkbox" checked={form.skillCodes?.includes(skill.code) ?? false} onChange={e => set({ skillCodes: e.target.checked ? [...(form.skillCodes ?? []), skill.code] : (form.skillCodes ?? []).filter(code => code !== skill.code) })} />{skill.name}</label>)}</div></div>}
              {form.targetAge != null && <label className="field"><span className="lbl">Mục tiêu sau lộ trình</span><textarea className="inp" rows={2} maxLength={500} value={form.outcomeGoal ?? ''} onChange={e => set({ outcomeGoal: e.target.value || null })} /></label>}
              <div className="field"><span className="lbl">Chủ đề <em className="rt-req">*</em> <InfoTip text="Chọn ít nhất 1 chủ đề phù hợp với lộ trình. Số tối đa do Admin đặt và được kiểm khi lưu." /></span>
                <Select ariaLabel="Chủ đề" multiple searchable maxSelected={MAX_CATEGORIES} searchPlaceholder="Gõ để tìm chủ đề…" placeholder="Chọn chủ đề" values={form.categoryIds.map(String)} options={categories.map(c => ({ value: String(c.id), label: c.displayName }))} onChangeValues={v => set({ categoryIds: v.map(Number) })} />
                {form.categoryIds.length > 0 && <div className="rt-chips">{form.categoryIds.map(id => <button type="button" key={id} className="pill draft rt-chip" aria-label={`Bỏ chủ đề ${categories.find(c => c.id === id)?.displayName ?? id}`} onClick={() => set({ categoryIds: form.categoryIds.filter(x => x !== id) })}>{categories.find(c => c.id === id)?.displayName ?? `#${id}`}<X className="ic" /></button>)}</div>}</div>
              <div className="field"><span className="lbl">Mức đọc <InfoTip text="Khoảng mức đọc phù hợp của bộ (1 là dễ nhất). Truyện ngoài khoảng này sẽ bị cảnh báo khi kiểm tra." /></span>
                <div className="rt-range">
                  <select className="inp" aria-label="Mức đọc từ" value={form.readingLevelMin} onChange={e => set({ readingLevelMin: Number(e.target.value) })}>{LEVELS.map(l => <option key={l} value={l}>{readingLevelInfo(l)?.shortLabel ?? `Mức ${l}`}</option>)}</select>
                  <span>đến</span>
                  <select className="inp" aria-label="Mức đọc đến" value={form.readingLevelMax} onChange={e => set({ readingLevelMax: Number(e.target.value) })}>{LEVELS.map(l => <option key={l} value={l}>{readingLevelInfo(l)?.shortLabel ?? `Mức ${l}`}</option>)}</select>
                </div></div>
              <div className="field"><span className="lbl">Số ngày gợi ý để đọc xong mỗi truyện <InfoTip text="Hạn gợi ý cho bé đọc xong một truyện, tính từ lúc mở truyện đó; hết hạn bé vẫn đọc tiếp được. Có thể đặt riêng cho từng truyện ở bước 2." /></span>
                <div className="rt-days-pick">
                  <div className="seg rt-seg" role="radiogroup" aria-label="Số ngày gợi ý để đọc xong mỗi truyện">
                    {DAY_CHOICES.map(d => <button type="button" key={d} role="radio" aria-checked={form.defaultDaysPerStory === d} className={form.defaultDaysPerStory === d ? 'on' : ''} onClick={() => set({ defaultDaysPerStory: d })}>{d} ngày</button>)}
                  </div>
                  <select className={`inp rt-days-other${DAY_CHOICES.includes(form.defaultDaysPerStory) ? '' : ' on'}`} aria-label="Số ngày khác" value={DAY_CHOICES.includes(form.defaultDaysPerStory) ? '' : form.defaultDaysPerStory} onChange={e => e.target.value && set({ defaultDaysPerStory: Number(e.target.value) })}>
                    <option value="">Khác…</option>{DAYS.filter(d => !DAY_CHOICES.includes(d)).map(d => <option key={d} value={d}>{d} ngày</option>)}
                  </select>
                </div>
                {(() => {
                  // Cùng cách tính TotalDays của backend: số ngày riêng của truyện, không có thì lấy mặc định.
                  const total = items.reduce((sum, i) => sum + (i.days ?? form.defaultDaysPerStory), 0);
                  const custom = items.filter(i => i.days != null).length;
                  return (
                    <p className="rt-days-total" aria-live="polite">
                      {items.length === 0
                        ? 'Cả lộ trình: chưa có truyện để tính tổng số ngày.'
                        : <>Cả lộ trình: khoảng <b>{total} ngày</b> ({items.length} truyện{custom > 0 ? `, ${custom} truyện đặt số ngày riêng` : ''}).</>}
                    </p>
                  );
                })()}
              </div>
            </div>
          </section>
          <section className="rt-step">
            <h4><span className="rt-num">2</span>Truyện trong lộ trình <span className="pill draft">{items.length}</span>
              <button type="button" className="btn btn-s rt-add" onClick={() => setPicking(true)}><Plus className="ic" />Thêm truyện</button></h4>
            {items.length === 0 ? <p className="empty-line">Chưa có truyện nào. Bấm “Thêm truyện” để chọn truyện cho bộ này.</p> : (
              <ol className="rt-stories">
                {items.map((i, index) => {
                  const info = titles[i.storyId];
                  return <li key={i.storyId} className={info && !info.eligible ? 'warn' : ''} data-phase={i.phase ?? undefined}>
                    <span className="rt-n">{index + 1}</span>
                    <span className="rt-cover" style={{ background: coverFor(info?.cover) }} aria-hidden />
                    <span className="rt-title"><b>{info?.title ?? `Truyện #${i.storyId}`}</b>
                      <span className="rt-pills">{info?.level != null && <span className="pill draft">Mức {info.level}</span>}{info && !info.eligible && <span className="pill flag"><CircleAlert className="ic" />Không còn phù hợp</span>}</span></span>
                    <label className="rt-field rt-days"><small>Số ngày gợi ý</small><select className={`inp${i.days == null ? ' unset' : ''}`} aria-label={`Số ngày đọc truyện ${index + 1}`} value={i.days ?? ''} onChange={e => setItems(v => v.map(x => x.storyId === i.storyId ? { ...x, days: e.target.value ? Number(e.target.value) : null } : x))}>
                      <option value="">Mặc định ({form.defaultDaysPerStory} ngày)</option>{DAYS.map(d => <option key={d} value={d}>{d} ngày</option>)}
                    </select></label>
                    {form.targetAge != null && <div className="rt-story-training"><label className="rt-field"><small>Giai đoạn</small><select className={`inp rt-phase${i.phase ? '' : ' unset'}`} aria-label={`Giai đoạn truyện ${index + 1}`} value={i.phase ?? ''} onChange={e => setItems(v => v.map(x => x.storyId === i.storyId ? { ...x, phase: e.target.value || null } : x))}><option value="" disabled hidden>Chọn giai đoạn</option><option value="Familiarize">Làm quen</option><option value="Practice">Rèn luyện</option><option value="Apply">Vận dụng</option></select></label><label className="rt-field"><small>Tương tác trọng tâm</small><select className={`inp${i.focusInteractionType ? '' : ' unset'}`} aria-label={`Tương tác trọng tâm truyện ${index + 1}`} value={i.focusInteractionType ?? ''} onChange={e => setItems(v => v.map(x => x.storyId === i.storyId ? { ...x, focusInteractionType: e.target.value || null } : x))}><option value="" disabled hidden>Chọn tương tác trọng tâm</option>{[...new Set((catalog?.domains.find(d => d.code === form.domain)?.skills ?? []).filter(s => form.skillCodes?.includes(s.code)).flatMap(s => s.interactionTypes))].map(type => <option key={type} value={type}>{LISTENING_TYPE_LABELS[type] ?? type}</option>)}</select></label></div>}
                    <span className="rt-actions">
                      <IconButton icon={ArrowUp} label="Lên" className="btn btn-g rt-move" disabled={index === 0} onClick={() => move(index, -1)} />
                      <IconButton icon={ArrowDown} label="Xuống" className="btn btn-g rt-move" disabled={index === items.length - 1} onClick={() => move(index, 1)} />
                      <IconButton icon={Trash2} label="Bỏ khỏi lộ trình" className="btn btn-g rt-del" onClick={() => setItems(v => v.filter(x => x.storyId !== i.storyId))} />
                    </span>
                  </li>;
                })}
              </ol>
            )}
          </section>
        </fieldset>
        <section className="rt-step">
          <h4><span className="rt-num">3</span>Kiểm tra và gửi duyệt</h4>
          <p className="sub">Hãy sửa các lỗi trước khi gửi; cảnh báo không chặn gửi duyệt.</p>
          {!detail ? <p className="empty-line">Lưu nháp để xem kết quả kiểm tra lộ trình.</p> : <>
            {detail.checks.length > 0 && <ul className="rt-checks">{detail.checks.map(c => <li key={c.code} className={c.passed ? 'ok' : c.isWarning ? 'warn' : 'bad'}>{c.passed ? <Check className="ic" /> : <CircleAlert className="ic" />}<span>{c.isWarning && <b>Cảnh báo: </b>}{c.message}</span></li>)}</ul>}
            {detail.lastReview && <p className="notice warn">Phản hồi của người duyệt: {detail.lastReview.generalNote ?? detail.lastReview.reason ?? detail.lastReview.decision}</p>}
            {moderator && <div className="rt-decide">
              {detail.isMine && detail.status === 'Draft' && <button className="btn btn-p" disabled={busy || dirty || !detail.canSubmit} title={dirty ? 'Lưu thay đổi trước khi gửi duyệt' : !detail.canSubmit ? 'Cần đạt hết các điều kiện ở trên' : undefined} onClick={() => void act(() => service.submit(detail.id), () => thenOpen(detail.id, 'Pending'))}><Send className="ic" />Gửi duyệt</button>}
              {detail.isMine && detail.status === 'PendingReview' && <button className="btn btn-s" disabled={busy} onClick={async () => { if (!(await confirmDialog('Rút yêu cầu duyệt lộ trình này?'))) return; void act(() => service.withdraw(detail.id), () => thenOpen(detail.id, 'Drafts')); }}><Undo2 className="ic" />Rút yêu cầu duyệt</button>}
              {(detail.status === 'Published' || group === 'Orphaned') && <button className="btn btn-s" disabled={busy} onClick={() => void act(() => service.clone(detail.id), (c) => thenOpen(c.roadmapId, 'Drafts'))}><Copy className="ic" />Nhân bản để sửa</button>}
              {detail.status === 'Published' && <button className="btn btn-no" disabled={busy} onClick={() => { setReason(''); setArchiving(true); }}><Archive className="ic" />Lưu trữ</button>}
              {detail.isMine && detail.status === 'Draft' && (dirty || !detail.canSubmit) && <span className="rt-why">{dirty ? 'Lưu thay đổi trước khi gửi duyệt.' : 'Cần đạt hết các điều kiện ở trên.'}</span>}
              {detail.status === 'PendingReview' && <span className="rt-why">Kiểm duyệt viên khác sẽ duyệt lộ trình này.</span>}
            </div>}
          </>}
        </section>
        {writable && dirty && <footer className="rt-foot">
          {missing.length > 0 && <span className="rt-why"><CircleAlert className="ic" />Còn thiếu: {missing.join(', ')}</span>}
          <button className="btn btn-p" disabled={busy || uncertainCreate || missing.length > 0} onClick={() => void save()}><Save className="ic" />{busy ? 'Đang lưu…' : 'Lưu nháp'}</button>
        </footer>}
      </section>
      </div> : <>
        <div className="mod-cards-tools">
          <div><b>{GROUPS.find(g => g.id === group)?.label}</b><span className="sub" role="status">{list ? `${list.totalCount} lộ trình` : note ? 'Lỗi tải dữ liệu' : 'Đang tải…'}</span></div>
          <div className="rt-groups" role="tablist" aria-label="Nhóm lộ trình">
            {GROUPS.map(g => <button key={g.id} role="tab" aria-selected={group === g.id} className={group === g.id ? 'on' : ''} onClick={() => { setGroup(g.id); setPage(1); }}>{g.label}</button>)}
          </div>
        </div>
        <p className="sub mod-section-hint">{GROUP_HINTS[group]}</p>
        <div className="mod-cards-scroll">
          {!list && !note && <p className="sub">Đang tải danh sách lộ trình…</p>}
          {list && list.items.length === 0 && <p className="empty-line">Chưa có lộ trình nào trong nhóm này.</p>}
          {list?.items.map(d => {
            const orphaned = group === 'Orphaned';
            const tone = orphaned ? 'stop' : d.status === 'PendingReview' ? 'wait' : 'held';
            const Icon = orphaned ? UserX : d.status === 'PendingReview' ? Hourglass : PencilLine;
            const label = orphaned ? 'Cần tiếp quản' : statusOf(d.status)[0];
            return <article key={d.id} className={`mod-compact-card mod-compact-card--${tone}`}>
              <div className="mod-compact-card-main">
                <span className={`mod-compact-card-icon st-prio ${tone}`} aria-hidden="true"><Icon className="ic" aria-hidden="true" /></span>
                <div className="mod-compact-card-copy">
                  <span className="mod-compact-card-kicker">Lộ trình mẫu{d.submittedAt && <> <span aria-hidden="true">·</span> Gửi duyệt {fmt(d.submittedAt)}</>}</span>
                  <b className="display mod-compact-card-title">{d.name}</b>
                  {!d.isMine && d.createdByName && <span className="mod-compact-card-author">Của {d.createdByName}</span>}
                  <span className="mod-compact-card-meta">
                    <span className={`mod-card-status mod-card-status--${tone}`}><Icon className="ic" aria-hidden="true" />{label}</span>
                    <span className="mod-card-due"><BookOpen className="ic" aria-hidden="true" />{d.storyCount} truyện</span>
                    {d.needsUpdate && <span className="mod-card-status mod-card-status--wait"><CircleAlert className="ic" aria-hidden="true" />Có truyện cần cập nhật</span>}
                  </span>
                </div>
                <button type="button" className="btn btn-g mod-compact-card-toggle" disabled={busy} onClick={() => void open(d.id)}>Xem chi tiết<ChevronRight className="ic" aria-hidden="true" /></button>
              </div>
            </article>;
          })}
        </div>
        <div className="mod-pager">
          <button type="button" className="btn btn-g" aria-label="Trang trước" disabled={!list || page <= 1} onClick={() => setPage(v => v - 1)}><ChevronLeft className="ic" /></button>
          <span className="sub">Trang {page}/{Math.max(1, list?.totalPages ?? 1)}</span>
          <button type="button" className="btn btn-g" aria-label="Trang tiếp" disabled={!list?.hasNextPage} onClick={() => setPage(v => v + 1)}><ChevronRight className="ic" /></button>
        </div>
      </>}
    </div>
    {picking && form && <RoadmapStoryPicker ageBand={form.ageBand} targetAge={form.targetAge ?? null} chosen={items.map(i => i.storyId)}
      onAdd={(s) => { setTitles(t => ({ ...t, [s.storyId]: { title: s.title ?? `Truyện #${s.storyId}`, level: s.readingLevel, eligible: true, cover: s.coverImageUrl ?? null } })); setItems(v => v.some(x => x.storyId === s.storyId) ? v : [...v, { storyId: s.storyId, days: null }]); }}
      onRemove={(id) => setItems(v => v.filter(x => x.storyId !== id))}
      onClose={() => setPicking(false)} />}
    {archiving && detail && <Dialog title="Lưu trữ lộ trình" onClose={() => { if (!busy) setArchiving(false); }}>
      <p style={{ margin: 0 }}>Lộ trình “{detail.name}” sẽ không còn hiện trong thư viện của phụ huynh.</p>
      <label className="field"><span className="lbl">Lý do <em className="rt-req">*</em></span><textarea className="inp" rows={3} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} placeholder="Ít nhất 3 ký tự" autoFocus /></label>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn btn-g" disabled={busy} onClick={() => setArchiving(false)}><X className="ic" />Hủy</button>
        <button className="btn btn-no" disabled={busy || reason.trim().length < 3} onClick={() => void act(() => service.archive(detail.id, reason)).then(ok => { if (ok) setArchiving(false); })}><Archive className="ic" />Lưu trữ</button>
      </div>
    </Dialog>}
  </section>;
}
