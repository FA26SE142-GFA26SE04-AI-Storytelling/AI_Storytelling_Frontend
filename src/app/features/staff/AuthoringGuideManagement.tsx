'use client';
import { useEffect, useRef, useState } from 'react';
import { confirmDialog } from '@/app/lib/confirm';
import { useUrlQuery } from '@/app/lib/urlQuery';
import { authoringGuideManagementService as api } from '@/app/services/authoringGuideManagementService';
import { useGuideManagement } from '@/app/features/story-workflow/useGuideManagement';
import type { GuideDraftPreview, GuideVersionDetail, GuideVersionSummary } from '@/app/types/authoringGuideManagement';
import type { StaffRole } from '@/app/types/auth';
import type { AuthoringGuide, PagedResult } from '@/app/types/backendContracts';
import Dialog from '@/app/components/Dialog';
import Frog from '@/app/components/brand/Frog';
import { FilePlus2, Plus, RefreshCw, Settings } from 'lucide-react';
import IconButton from '@/app/components/IconButton';
import GuideHistorySection from './GuideHistorySection';
import GuideItemEditor from './GuideItemEditor';
import GuideList from './GuideList';
import GuidePreviewSection from './GuidePreviewSection';
import type { GoTo } from './adminTodo';
import { diffGuides, nextGuideId, swapWithNeighbour } from './guideDiff';
import { AccessNotice, useAccess } from './staffAccess';
import { Page } from './ui';

type Tab = 'published' | 'draft' | 'history';
const itemBody = ({ id: _id, audienceRole: _audience, ...rest }: AuthoringGuide) => { void _id; void _audience; return rest; };

/** Tài liệu 10 — Trang Hướng dẫn sáng tác (catalog mẫu do kiểm duyệt viên quản lý; 3 tab Đang dùng / Bản nháp / Lịch sử, chặn mất form khi đang lưu / lỗi 409). */
export default function AuthoringGuideManagement({ go, role }: { go?: GoTo; role?: StaffRole } = {}) {
  const h = useGuideManagement();
  const model = h.overview;
  const { setNote } = h;
  const [history, setHistory] = useState<PagedResult<GuideVersionSummary> | null>(null);
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState<GuideVersionDetail | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [tryId, setTryId] = useState<string | null>(null);
  const [newGroup, setNewGroup] = useState<string | undefined>(undefined);
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState<GuideDraftPreview | null>(null);
  const [purpose, setPurpose] = useState('');
  const [group, setGroup] = useState('');
  const [previewPage, setPreviewPage] = useState(1);
  const [values, setValues] = useState<Record<string, string>>({});
  const [reading, setReading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [query, setQuery] = useUrlQuery();
  const rawTab = query.get('tab');
  const tabChoice: Tab | null = rawTab === 'published' || rawTab === 'draft' || rawTab === 'history' ? rawTab : null;
  const setTabChoice = (t: Tab) => setQuery({ tab: t });
  const versionCtrl = useRef<AbortController | null>(null);
  const draftItems = model?.draft?.items ?? [];
  const item = draftItems.find(g => g.id === selected);
  const tryItem = draftItems.find(g => g.id === tryId);
  const tab: Tab = tabChoice === 'draft' && !model?.draft ? 'published' : tabChoice ?? (model?.draft ? 'draft' : 'published');
  const diff = diffGuides(model?.published?.items ?? [], draftItems);
  const changeCount = Object.values(diff.byId).filter(c => c !== 'unchanged').length + diff.removed.length;

  useEffect(() => {
    const controller = new AbortController();
    void api.versions(page, controller.signal).then(r => {
      if (!controller.signal.aborted) {
        setHistory(r.data);
        if (!r.success && r.message) setNote(r.message);
      }
    });
    return () => {
      controller.abort();
      versionCtrl.current?.abort();
    };
  }, [page, model?.revisionToken, setNote]);

  const discardEdits = async () => !dirty || await confirmDialog('Bỏ thay đổi hướng dẫn chưa lưu?');

  const load = async () => {
    if (h.busy || reading) return;
    if (!(await discardEdits())) return;
    const ok = await h.load();
    if (ok) {
      setDirty(false);
      setPreview(null);
      setEditing(false);
    }
  };

  const select = async (id: string | null, groupKey?: string) => {
    if (h.busy || !(await discardEdits())) return;
    setSelected(id);
    setNewGroup(groupKey);
    setDirty(false);
    setValues({});
    setPreview(null);
    setEditing(true);
  };

  const closeEditor = async () => {
    if (h.busy) return;
    if (await discardEdits()) {
      setDirty(false);
      setEditing(false);
    }
  };

  const openVersion = async (versionId: number) => {
    versionCtrl.current?.abort();
    const controller = new AbortController();
    versionCtrl.current = controller;
    setReading(true);
    const r = await api.version(versionId, controller.signal);
    if (controller.signal.aborted) return;
    setReading(false);
    if (r.success && r.data) setVersion(r.data);
    else if (!r.success) setNote(r.message || 'Không tải được chi tiết phiên bản hướng dẫn.');
  };

  const runPreview = async (render = false, pageOverride?: number) => {
    if (!model || !model.draft || reading || h.busy || h.blocked || dirty) return;
    setReading(true);
    setPreview(null);
    const r = await api.preview({
      revisionToken: model.revisionToken,
      purpose: purpose || null,
      group: group || null,
      pageIndex: pageOverride ?? previewPage,
      pageSize: 10,
      guideId: render ? tryItem?.id : null,
      values: render ? values : null,
    });
    setReading(false);
    if (r.success) setPreview(r.data);
    else setNote(r.message || 'Xem thử thất bại; các giá trị biến bạn vừa nhập vẫn được giữ.');
  };

  const write = async (call: Parameters<typeof h.write>[0]) => {
    setPreview(null);
    const ok = await h.write(call);
    if (ok) setDirty(false);
    return ok;
  };

  const disabled = h.busy || h.blocked || reading || !model;
  const access = useAccess('guide.manage');
  // Giới hạn sinh lại theo quyền payment.manage; Moderator không có trang Cấu hình hệ thống nên không hiện nút.
  const canPay = useAccess('payment.manage').state !== 'Hidden';
  const canAiSettings = role === 'Administrator' && canPay;
  const openAiSettings = async () => { if (await discardEdits()) go?.('system-settings', null, { group: 'regeneration' }); };
  // Chỉ xem: đọc, xem thử và mở lịch sử vẫn dùng được, mọi nút ghi bị khoá.
  const writeDisabled = disabled || access.state === 'Blocked';
  const previewValid = preview?.revisionToken === model?.revisionToken && !!preview && !dirty;

  /** Đổi chỗ hai mục liền kề: hai lần lưu nối tiếp trong một thao tác ghi, lần sau dùng token mới của lần trước. */
  const move = (id: string, dir: 'up' | 'down') => {
    if (!model || dirty) return;
    const peers = draftItems.filter(g => g.supportGroup === draftItems.find(x => x.id === id)?.supportGroup);
    const pair = swapWithNeighbour(peers, id, dir);
    if (!pair) return;
    void write(async () => {
      let token = model.revisionToken;
      let last = await api.upsert(pair[0].id, { ...itemBody(pair[0]), revisionToken: token });
      if (last.success && last.data) {
        token = last.data.revisionToken;
        last = await api.upsert(pair[1].id, { ...itemBody(pair[1]), revisionToken: token });
      }
      return last;
    });
  };

  const removeItem = async (g: AuthoringGuide) => {
    if (!model || dirty) return;
    if (await confirmDialog(`Xóa hướng dẫn “${g.title}” khỏi bản nháp? Bản đang dùng không bị ảnh hưởng.`)) void write(() => api.remove(g.id, model.revisionToken));
  };

  const publishSummary = [
    diff.removed.length ? `${diff.removed.length} mục bị xóa` : '',
    Object.values(diff.byId).filter(c => c === 'edited').length ? `${Object.values(diff.byId).filter(c => c === 'edited').length} mục đã sửa` : '',
    Object.values(diff.byId).filter(c => c === 'new').length ? `${Object.values(diff.byId).filter(c => c === 'new').length} mục mới` : '',
  ].filter(Boolean);

  const step = !model?.draft ? 0 : previewValid ? 3 : changeCount > 0 ? 2 : 1;

  return (
    <Page
      title="Hướng dẫn sáng tác cho phụ huynh"
      actions={canAiSettings && <IconButton icon={Settings} label="Cài đặt tạo truyện AI" className="btn btn-s" onClick={() => void openAiSettings()} />}
    >
      <AccessNotice access={access} />
      {h.note && (
        <p className={`notice ${h.errorKind ? 'err' : ''}`} role={h.errorKind ? 'alert' : 'status'} data-inline-notice>
          {h.errorKind === 'load' ? 'Lỗi tải dữ liệu: ' : h.errorKind === 'save' ? 'Lỗi lưu thay đổi: ' : ''}
          {h.note}
        </p>
      )}
      {h.blocked && model && (
        <p className="notice warn" role="status" data-inline-notice>
          Dữ liệu vừa thay đổi hoặc chưa rõ kết quả lưu. Hãy bấm Đồng bộ trước khi sửa tiếp; nội dung hiện tại được giữ nguyên.
        </p>
      )}

      {!model && h.blocked && (
        <div className="st-card st-empty">
          <Frog size={110} mood="think" />
          <b className="display">Chưa tải được bộ hướng dẫn</b>
          <div className="row">
            <button type="button" className="btn btn-s" disabled={h.busy || reading} onClick={() => void load()}><RefreshCw className="ic" />Đồng bộ</button>
          </div>
        </div>
      )}

      {model && (
        <>
          <section className="st-card gd-status" aria-label="Trạng thái bộ hướng dẫn">
            <div className="gd-status-top">
              <div>
                <b>Đang dùng: {model.published?.version.catalogVersion ?? 'Chưa có'}</b>
                <span className="sub"> · {model.published?.items.length ?? 0} mục</span>
                {model.draft && <span className="sub"> · Bản nháp {model.draft.version.catalogVersion}{changeCount ? `: ${changeCount} thay đổi` : ': chưa có thay đổi'}</span>}
              </div>
              <div className="row st-wrap">
                <button type="button" className="btn btn-s" disabled={h.busy || reading} onClick={() => void load()} title="Tải lại bộ hướng dẫn mới nhất">
                  <RefreshCw className="ic" />Đồng bộ
                </button>
                {!model.draft && (
                  <button type="button" className="btn btn-p" disabled={writeDisabled || !model.published} onClick={() => void write(() => api.createDraft(null)).then(ok => { if (ok) setTabChoice('draft'); })} title="Tạo bản nháp từ bản đang dùng">
                    <FilePlus2 className="ic" />Tạo bản nháp
                  </button>
                )}
              </div>
            </div>
            {model.draft && (
              <ol className="gd-steps" aria-label="Các bước phát hành">
                {['Chỉnh sửa nháp', 'Xem thử', 'Phát hành'].map((label, i) => (
                  <li key={label} className={i + 1 < step ? 'done' : i + 1 === step ? 'on' : ''}><span className="gd-dot">{i + 1}</span>{label}</li>
                ))}
              </ol>
            )}
          </section>

          <div className="gd-tabs" role="tablist" aria-label="Khu vực hướng dẫn">
            {([['published', 'Đang dùng'], ['draft', 'Bản nháp'], ['history', 'Lịch sử']] as const).map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} className={`gd-tab${tab === key ? ' on' : ''}`}
                disabled={key === 'draft' && !model.draft} onClick={() => setTabChoice(key)}>{label}</button>
            ))}
          </div>

          {tab === 'published' && (
            <section className="st-card" aria-label="Bản đang phát hành">
              <h3>Đang phát hành (chỉ đọc)</h3>
              <p className="sub">{model.locale} · {model.published?.items.length ?? 0} mục hướng dẫn. Đây là nội dung phụ huynh đang thấy; muốn sửa hãy tạo bản nháp.</p>
              <GuideList items={model.published?.items ?? []} editable={false} disabled={disabled} />
            </section>
          )}

          {tab === 'draft' && model.draft && (
            <>
              <section className="st-card" aria-label="Bản nháp hướng dẫn">
                <h3>Bản nháp: {model.draft.version.catalogVersion}</h3>
                <p className="sub">Mục có nhãn Mới / Đã sửa / Bị xóa là khác so với bản đang dùng.</p>
                <div className="row st-wrap">
                  <button type="button" className="btn btn-s" disabled={writeDisabled} onClick={() => void select(null)}>
                    <Plus className="ic" />Thêm hướng dẫn
                  </button>
                  <button type="button" className="btn btn-no" disabled={writeDisabled} onClick={async () => { if (await confirmDialog('Hủy toàn bộ bản nháp hướng dẫn?') && await discardEdits()) void write(() => api.discard(model.revisionToken)); }}>
                    Hủy bản nháp
                  </button>
                </div>
                <GuideList
                  items={draftItems}
                  changes={diff.byId}
                  removed={diff.removed}
                  editable
                  disabled={writeDisabled || dirty}
                  onEdit={id => void select(id)}
                  onAdd={key => void select(null, key)}
                  onMove={move}
                  onRemove={g => void removeItem(g)}
                  onRestore={g => void write(() => api.upsert(g.id, { ...itemBody(g), revisionToken: model.revisionToken }))}
                />
              </section>

              {editing && (
                <Dialog title={item ? 'Sửa hướng dẫn' : 'Thêm hướng dẫn'} onClose={() => void closeEditor()} wide>
                  <GuideItemEditor
                    key={`${model.revisionToken}:${selected ?? 'new'}:${newGroup ?? ''}`}
                    item={item}
                    disabled={writeDisabled}
                    initialGroup={newGroup}
                    makeId={(g, t) => nextGuideId(g, t, [...draftItems, ...diff.removed])}
                    orderFor={g => Math.max(0, ...draftItems.filter(x => x.supportGroup === g).map(x => x.order)) + 1}
                    countIn={g => draftItems.filter(x => x.supportGroup === g).length}
                    onDirty={() => { setDirty(true); setPreview(null); }}
                    onSave={(id, value) => void write(() => api.upsert(id, { ...value, revisionToken: model.revisionToken })).then(ok => { if (ok) setEditing(false); })}
                  />
                </Dialog>
              )}

              <GuidePreviewSection
                purpose={purpose}
                group={group}
                previewPage={previewPage}
                selectedGuide={tryItem}
                guides={draftItems}
                values={values}
                preview={preview}
                previewValid={previewValid}
                dirty={dirty}
                disabled={disabled}
                publishDisabled={access.state === 'Blocked'}
                onPurposeChange={v => { setTryId(null); setPurpose(v); setPreview(null); setPreviewPage(1); }}
                onGroupChange={v => { setTryId(null); setGroup(v); setPreview(null); setPreviewPage(1); }}
                onPreviewPageChange={p => { setPreviewPage(p); setPreview(null); }}
                onSelectGuide={id => { setTryId(id); setValues({}); setPreview(null); }}
                onValueChange={(k, v) => { setValues(prev => ({ ...prev, [k]: v })); setPreview(null); }}
                onRunPreview={(render, p) => void runPreview(render, p)}
                onPublish={() => setPublishing(true)}
              />

              {publishing && (
                <Dialog title="Phát hành bộ hướng dẫn" onClose={() => setPublishing(false)}>
                  <p>Phụ huynh sẽ thấy bộ hướng dẫn mới ngay sau khi phát hành.</p>
                  <p className="sub">{publishSummary.length ? `Thay đổi so với bản đang dùng: ${publishSummary.join(', ')}.` : 'Không có thay đổi nào so với bản đang dùng.'}</p>
                  <div className="row" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="btn btn-g" onClick={() => setPublishing(false)}>Để sau</button>
                    <button type="button" className="btn btn-ok" disabled={writeDisabled || !previewValid} onClick={() => { setPublishing(false); void write(() => api.publish(model.revisionToken)); }}>Phát hành</button>
                  </div>
                </Dialog>
              )}
            </>
          )}
        </>
      )}

      {(tab === 'history' || !model) && (
        <GuideHistorySection
          history={history}
          page={page}
          version={version}
          hasDraft={!!model?.draft}
          disabled={disabled}
          createDisabled={access.state === 'Blocked'}
          onPageChange={setPage}
          onSelectVersion={versionId => void openVersion(versionId)}
          onCreateDraftFrom={versionId => void write(() => api.createDraft(versionId))}
        />
      )}
    </Page>
  );
}
