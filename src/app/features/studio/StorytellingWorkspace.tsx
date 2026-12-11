'use client';

import '@/app/styles/features/studio/storytelling-workspace.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, CircleAlert, MessageCircle, Plus, RefreshCw, Save, Trash2, WandSparkles } from 'lucide-react';
import { confirmDialog } from '@/app/lib/confirm';
import { aiStoryCreationService as api } from '@/app/services/aiStoryCreationService';
import type { StorytellingPackageDto } from '@/app/types/aiStory';
import StorytellingFactsSection from './StorytellingFactsSection';
import { PhrasesField, QuestionForm, UnansweredQuestions } from './StorytellingQuestions';
import {
  confirmBlockers, generateMode, groupStorytellingItems, isDeletableStorytellingItem, isPendingFact, isReadyItem, parsePhrases,
  storytellingGroupOf, storytellingItemLabel, storytellingProgress, storytellingReviewRules,
  type StorytellingConversation, type StorytellingItem,
} from './useStorytellingPackage';

const ACTION_TEXT: Record<string, string> = {
  load: 'Đang tải gói hội thoại…',
  generate: 'Đang soạn lời và tạo giọng đọc, có thể mất vài phút. Bạn đừng đóng hay tải lại trang.',
  suggest: 'AI đang đọc truyện để đề xuất dữ kiện…',
  confirm: 'Đang xác nhận gói hội thoại…',
  reopen: 'Đang mở lại gói để bổ sung…',
  'question:suggest': 'AI đang soạn thêm câu hỏi và tạo giọng đọc, có thể mất vài phút. Các câu đang có được giữ nguyên.',
};
/** Lỗi của một mục cụ thể hiện trong phần chi tiết của mục đó; còn lại hiện ở đầu tab. */
const isDetailAction = (action: string) => /^(fact|item):|^question:add$/.test(action);

export type StorytellingView = 'media' | 'conversation';

/** Hai tab của khung giữa ở bước chuẩn bị truyện: xem tranh & giọng đọc, hoặc duyệt hội thoại. */
export function StorytellingTabs({ value, onChange, conversation }: {
  value: StorytellingView;
  onChange: (value: StorytellingView) => void;
  conversation: StorytellingConversation;
}) {
  const { pack } = conversation;
  const { approvedFacts, totalFacts } = storytellingProgress(pack);
  const confirmed = storytellingReviewRules(pack, false, false, false).effectivelyConfirmed;
  return (
    <div className="stw-tabs" role="tablist" aria-label="Phần chuẩn bị của truyện">
      <button type="button" role="tab" aria-selected={value === 'media'} className={value === 'media' ? 'on' : ''} onClick={() => onChange('media')}>Tranh và giọng đọc</button>
      <button type="button" role="tab" aria-selected={value === 'conversation'} className={value === 'conversation' ? 'on' : ''} onClick={() => onChange('conversation')}>
        Hội thoại
        {confirmed ? <span className="pill ok">Đã xác nhận</span>
          : totalFacts > 0 && <span className={`pill ${approvedFacts < totalFacts ? 'wait' : 'ok'}`}>Duyệt {approvedFacts}/{totalFacts}</span>}
      </button>
    </div>
  );
}

/** Tóm tắt ở cột phải: chỉ báo tiến độ và mở tab, mọi thao tác nằm trong tab Hội thoại. */
export function StorytellingSummary({ conversation, onOpen }: { conversation: StorytellingConversation; onOpen: () => void }) {
  const { pack, action, error } = conversation;
  const { readyItems, totalItems, approvedFacts, totalFacts } = storytellingProgress(pack);
  const confirmed = storytellingReviewRules(pack, false, false, false).effectivelyConfirmed;
  const row = (done: boolean, label: string, detail: string) => (
    <div className="ck"><span className={`st ${done ? 'ok' : 'warn'}`}>{done ? <Check /> : <CircleAlert />}</span>{label}<small>{detail}</small></div>
  );
  return (
    <section className="prep-group" aria-label="Hội thoại cùng người kể">
      <div className="sec-h"><span>Hội thoại cùng người kể</span></div>
      {pack && <div className="prep-list">
        {row(totalItems > 0 && readyItems === totalItems, 'Lời mời và lời đáp', totalItems ? `${readyItems}/${totalItems}` : 'Chưa tạo')}
        {row(approvedFacts === totalFacts, 'Dữ kiện đã duyệt', totalFacts ? `${approvedFacts}/${totalFacts}` : 'Không có')}
        {row(confirmed, confirmed ? 'Đã xác nhận hội thoại' : 'Chờ xác nhận hội thoại', '')}
      </div>}
      <div className="studio-actions">
        {action && <p role="status">{ACTION_TEXT[action] ?? 'Đang lưu…'}</p>}
        {!pack && error && <p className="notice err" role="alert" data-inline-notice>{error.text}</p>}
        <button type="button" className="btn btn-s" onClick={onOpen}><MessageCircle className="ic" aria-hidden />Mở tab Hội thoại</button>
      </div>
    </section>
  );
}

/** Toàn bộ việc duyệt hội thoại: tạo câu, xem/sửa/nghe từng câu, duyệt dữ kiện và xác nhận gói. */
export default function StorytellingWorkspace({ conversation, hidden = false }: { conversation: StorytellingConversation; hidden?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const { storyId, pack, action, error, run } = conversation;
  // Giữ nguyên phần đang sửa khi sang tab khác, nhưng không để câu nghe thử phát tiếp phía sau.
  useEffect(() => {
    if (hidden) root.current?.querySelectorAll('audio').forEach(audio => audio.pause());
  }, [hidden]);

  return (
    <div ref={root} className="stw" hidden={hidden} aria-busy={!!action}>
      {pack ? <PackageReview key={pack.storyVersionId} conversation={conversation} pack={pack} /> : (
        <div className="stw-empty">
          {error ? <p className="notice err" role="alert" data-inline-notice>{error.text}</p>
            : <p role="status">{action ? ACTION_TEXT.load : 'Chưa tải gói hội thoại.'}</p>}
          <button type="button" className="btn btn-s" disabled={!!action} onClick={() => void run('load', () => api.getStorytellingPackage(storyId))}>
            <RefreshCw className="ic" aria-hidden />Tải gói hội thoại
          </button>
        </div>
      )}
    </div>
  );
}

function PackageReview({ conversation, pack }: { conversation: StorytellingConversation; pack: StorytellingPackageDto }) {
  const { storyId, action, error, reviewed, disabled, canReopen, setReviewed, run } = conversation;
  const facts = pack.facts ?? [];
  const [view, setView] = useState<'items' | 'facts'>(() => (pack.items.length > 0 && facts.some(isPendingFact) ? 'facts' : 'items'));
  const dirty = useRef({ items: false, facts: false });
  const setItemsDirty = useCallback((value: boolean) => { dirty.current.items = value; }, []);
  const setFactsDirty = useCallback((value: boolean) => { dirty.current.facts = value; }, []);
  const leave = async (part: 'items' | 'facts') =>
    !dirty.current[part] || confirmDialog('Bỏ phần đang sửa? Bạn chưa lưu thay đổi ở mục này.');

  const rules = storytellingReviewRules(pack, disabled, !!action, reviewed);
  const { editable, effectivelyConfirmed: confirmed } = rules;
  const { readyItems, totalItems, approvedFacts, totalFacts } = storytellingProgress(pack);
  const blockers = confirmBlockers(pack);
  const mode = generateMode(pack);
  const staleItems = pack.items.some(item => !item.sourceMatches);
  const steps: [boolean, string, string][] = [
    [totalItems > 0 && readyItems === totalItems, 'Tạo câu', totalItems ? `${readyItems}/${totalItems}` : 'chưa có'],
    [approvedFacts === totalFacts, 'Duyệt dữ kiện', totalFacts ? `${approvedFacts}/${totalFacts}` : 'không bắt buộc'],
    [confirmed, 'Xác nhận', ''],
  ];
  const current = steps.findIndex(([done]) => !done);

  async function generate() {
    if (mode === 'rewrite' && !(await confirmDialog(`Soạn lại toàn bộ ${totalItems} câu? AI sẽ viết mới từ đầu, các câu bạn đã sửa sẽ mất. Dữ kiện vẫn được giữ.`))) return;
    if (await run('generate', () => api.generateStorytellingPackage(storyId))) setView('items');
  }
  async function suggest() {
    const replaced = facts.filter(f => f.origin === 'ai' && !f.isApproved).length;
    if (replaced > 0 && !(await confirmDialog(`Đề xuất lại dữ kiện? ${replaced} đề xuất AI chưa duyệt sẽ bị thay bằng bộ mới. Dữ kiện đã duyệt hoặc tự viết được giữ.`))) return;
    await run('suggest', () => api.suggestStorytellingFacts(storyId));
  }
  async function removeFact(id: string) {
    if (await confirmDialog('Xoá dữ kiện này? Người kể sẽ không dùng nó khi trả lời bé.')) await run(`fact:${id}:delete`, () => api.deleteStorytellingFact(storyId, id));
  }

  return (
    <>
      <div className="stw-top">
        <ol className="stw-steps" aria-label="Các bước chuẩn bị hội thoại">
          {steps.map(([done, label, detail], i) => (
            <li key={label} className={done ? 'done' : i === current ? 'now' : ''} aria-current={i === current ? 'step' : undefined}>
              <span className="num">{done ? <Check aria-label="Xong" /> : i + 1}</span><b>{label}</b>{detail && <small>{detail}</small>}
            </li>
          ))}
        </ol>
        <div className="stw-bar-actions">
          <button type="button" className="btn btn-g" disabled={!!action} onClick={() => void run('load', () => api.getStorytellingPackage(storyId))}><RefreshCw className="ic" aria-hidden />Tải lại</button>
          {rules.showGenerate && (
            <button type="button" className={`btn ${mode === 'rewrite' && !staleItems ? 'btn-s' : 'btn-p'}`} disabled={!editable} onClick={() => void generate()}>
              <WandSparkles className="ic" aria-hidden />
              {action === 'generate' ? 'Đang tạo…' : mode === 'create' ? 'Tạo lời mời và lời đáp' : mode === 'retry' ? 'Thử lại các câu lỗi' : 'Soạn lại toàn bộ'}
            </button>
          )}
        </div>
      </div>

      {action && ACTION_TEXT[action] && <p className="notice warn" role="status" data-inline-notice>{ACTION_TEXT[action]}</p>}
      {error && !isDetailAction(error.action) && <p className="notice err" role="alert" data-inline-notice>{error.text}</p>}
      {rules.staleSource && <p className="notice warn" role="status" data-inline-notice>
        Nội dung truyện đã đổi sau khi tạo gói.
        {staleItems && ' Hãy soạn lại các câu.'}
        {rules.staleFactCount > 0 && ` Có ${rules.staleFactCount} dữ kiện cần xem lại đoạn căn cứ, lưu và duyệt lại.`}
      </p>}

      {!confirmed && pack.hasLiveVersion && <p className="notice ok" role="status" data-inline-notice>
        Bé vẫn đang dùng bản đã xác nhận trước. Bản bạn đang sửa chỉ thay thế khi bạn nghe thử và xác nhận lại.
      </p>}

      <div className="stw-switch" role="tablist" aria-label="Nội dung hội thoại">
        <button type="button" role="tab" aria-selected={view === 'items'} className={view === 'items' ? 'on' : ''} onClick={() => setView('items')}>Lời mời và lời đáp <span>{totalItems}</span></button>
        <button type="button" role="tab" aria-selected={view === 'facts'} className={view === 'facts' ? 'on' : ''} onClick={() => setView('facts')}>Dữ kiện căn cứ <span>{totalFacts}</span></button>
      </div>

      <div className="stw-body" hidden={view !== 'items'}>
        <ItemsView conversation={conversation} pack={pack} canEdit={rules.canEditItem} confirmed={confirmed} active={view === 'items'}
          confirmLeave={() => leave('items')} onDirtyChange={setItemsDirty} />
      </div>
      <div className="stw-body" hidden={view !== 'facts'}>
        <StorytellingFactsSection
          facts={facts} segments={pack.segments ?? []} isConfirmed={confirmed} editable={editable} action={action} error={error}
          confirmLeave={() => leave('facts')} onDirtyChange={setFactsDirty}
          onSuggest={() => void suggest()}
          onAdd={body => run('fact:new:add', () => api.addStorytellingFact(storyId, body))}
          onUpdate={(id, body) => run(`fact:${id}:save`, () => api.updateStorytellingFact(storyId, id, body))}
          onApprove={(id, approved) => run(`fact:${id}:approve`, () => api.approveStorytellingFact(storyId, id, approved))}
          onDelete={id => void removeFact(id)}
        />
      </div>

      <footer className="stw-confirm">
        {confirmed ? <>
          <p className="notice ok" role="status" data-inline-notice>Đã xác nhận gói hội thoại. Nếu bé đang mở truyện, hãy thoát ra và mở lại để trò chuyện với người kể.</p>
          {canReopen && <button type="button" className="btn btn-s" disabled={disabled || !!action} onClick={() => void run('reopen', () => api.reopenStorytellingPackage(storyId))}>
            <Plus className="ic" aria-hidden />{action === 'reopen' ? 'Đang mở…' : 'Bổ sung câu hỏi'}
          </button>}
        </> : <>
          {blockers.length > 0
            ? <p role="status">{blockers.join(' ')}</p>
            : <label><input type="checkbox" checked={reviewed} disabled={!editable} onChange={e => setReviewed(e.target.checked)} />Tôi đã kiểm tra lời thoại và nghe thử gói hội thoại này</label>}
          <button type="button" className="btn btn-p" disabled={!rules.canSubmitConfirm || blockers.length > 0}
            onClick={() => void run('confirm', () => api.confirmStorytellingPackage(storyId, pack.storyVersionId, pack.packageRevision))}>
            <Check className="ic" aria-hidden />{action === 'confirm' ? 'Đang xác nhận…' : 'Xác nhận gói hội thoại'}
          </button>
        </>}
      </footer>
    </>
  );
}

function ItemsView({ conversation, pack, canEdit, confirmed, active, confirmLeave, onDirtyChange }: {
  conversation: StorytellingConversation;
  pack: StorytellingPackageDto;
  canEdit: boolean;
  confirmed: boolean;
  active: boolean;
  confirmLeave: () => Promise<boolean>;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [filter, setFilter] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addingTo, setAddingTo] = useState<number | null>(null);
  const [suggested, setSuggested] = useState<{ count: number; revision: number } | null>(null);
  const { storyId, action, run } = conversation;
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!active) root.current?.querySelectorAll('audio').forEach(audio => audio.pause());
  }, [active]);
  const todo = pack.items.filter(item => !isReadyItem(item));
  const shown = filter === 'all' ? pack.items : filter === 'todo' ? todo : pack.items.filter(item => String(item.sceneIndex) === filter);
  const groups = groupStorytellingItems(shown);
  const selected = shown.find(item => item.itemId === selectedId) ?? groups[0]?.groups[0]?.items[0];
  const scenes = groupStorytellingItems(pack.items).map(group => group.sceneIndex);

  async function leaveThen(next: () => void) {
    if (await confirmLeave()) next();
  }

  function openForm(sceneId: number) {
    void leaveThen(() => setAddingTo(sceneId));
  }
  async function suggest() {
    if (!(await confirmLeave())) return;
    if (await run('question:suggest', () => api.suggestStorytellingQuestions(storyId))) setSuggested({ count: pack.items.length, revision: pack.packageRevision });
  }
  const added = suggested && !action && pack.packageRevision <= suggested.revision + 1 ? pack.items.length - suggested.count : null;

  if (pack.items.length === 0) return <div className="stw-empty"><p>Chưa có câu nào. Bấm “Tạo lời mời và lời đáp” để AI soạn theo từng cảnh và tạo giọng đọc.</p></div>;

  return (
    <div ref={root} className="stw-view">
      <div className="stw-bar">
        <label className="stw-filter">Hiện
          <select className="inp" value={filter} onChange={e => { const value = e.target.value; void leaveThen(() => setFilter(value)); }}>
            <option value="all">Tất cả cảnh ({pack.items.length} câu)</option>
            <option value="todo">Chưa có giọng đọc ({todo.length})</option>
            {scenes.map(index => <option key={index} value={String(index)}>Cảnh {index + 1}</option>)}
          </select>
        </label>
        {!confirmed && <div className="stw-bar-actions">
          <button type="button" className="btn btn-s" disabled={!canEdit} onClick={() => openForm(selected?.sceneId ?? pack.items[0].sceneId)}><Plus className="ic" aria-hidden />Thêm câu hỏi</button>
          <button type="button" className="btn btn-s" disabled={!canEdit} onClick={() => void suggest()}>
            <WandSparkles className="ic" aria-hidden />{action === 'question:suggest' ? 'Đang soạn…' : 'AI soạn thêm câu hỏi'}
          </button>
        </div>}
      </div>
      {added !== null && <p className="sub" role="status">{added > 0
        ? `Đã thêm ${added} câu hỏi. Hãy nghe thử và sửa lại nếu cần.`
        : 'AI chưa tìm thêm được câu mới. Bạn có thể tự thêm câu hỏi.'}</p>}
      <UnansweredQuestions storyId={storyId} canAdd={canEdit} onPick={openForm} />
      <div className="stw-split">
        <div className="stw-list" role="group" aria-label="Danh sách lời mời và lời đáp">
          {groups.map(group => (
            <section key={group.sceneIndex} aria-label={`Cảnh ${group.sceneIndex + 1}`}>
              <h4>Cảnh {group.sceneIndex + 1}</h4>
              {group.groups.flatMap(g => g.items.map(item => {
                const on = addingTo === null && item.itemId === selected?.itemId;
                return (
                  <button key={item.itemId} type="button" className={`stw-row${on ? ' on' : ''}`} aria-current={on || undefined}
                    onClick={() => { if (!on) void leaveThen(() => { setAddingTo(null); setSelectedId(item.itemId); }); }}>
                    <small>{g.label}</small>
                    <b>{storytellingItemLabel(item)}</b>
                    {!isReadyItem(item) && <ItemState item={item} />}
                  </button>
                );
              }))}
            </section>
          ))}
          {shown.length === 0 && <p className="stw-none">Mọi câu đã có giọng đọc.</p>}
        </div>
        {addingTo !== null && !confirmed ? (
          <QuestionForm key={addingTo} conversation={conversation} pack={pack} sceneId={addingTo} onDirtyChange={onDirtyChange} onDone={() => setAddingTo(null)} />
        ) : selected ? (
          <ItemDetail key={`${selected.itemId}|${selected.text}|${selected.matchPhrases?.join('|') ?? ''}`} item={selected} conversation={conversation} canEdit={canEdit} confirmed={confirmed}
            sceneText={(pack.segments ?? []).filter(s => s.sceneIndex === selected.sceneIndex).map(s => s.text).join('\n')} onDirtyChange={onDirtyChange} />
        ) : <div className="stw-detail stw-none" />}
      </div>
    </div>
  );
}

function ItemState({ item }: { item: StorytellingItem }) {
  const [tone, label] = isReadyItem(item) ? ['ok', 'Đã có giọng đọc'] : item.audioStatus === 'Failed' ? ['flag', 'Lỗi giọng đọc'] : ['wait', 'Cần tạo lại'];
  return <span className={`pill ${tone}`}>{label}</span>;
}

function ItemDetail({ item, sceneText, conversation, canEdit, confirmed, onDirtyChange }: {
  item: StorytellingItem;
  sceneText: string;
  conversation: StorytellingConversation;
  canEdit: boolean;
  confirmed: boolean;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { storyId, action, error, run } = conversation;
  const [text, setText] = useState(item.text);
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const { group, label } = storytellingGroupOf(item.partKey ?? '');
  const phrases = item.matchPhrases ?? [];
  const [asked, setAsked] = useState(phrases.join('\n'));
  const isQuestion = group === 'question';
  const textChanged = text.trim() !== item.text.trim();
  const phrasesChanged = isQuestion && parsePhrases(asked).join('\n') !== phrases.join('\n');
  const changed = textChanged || phrasesChanged;
  const canSave = canEdit && changed && !!text.trim() && (!isQuestion || parsePhrases(asked).length > 0);
  useEffect(() => { onDirtyChange(changed); }, [changed, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);
  const prefix = `item:${item.itemId}:`;

  async function remove() {
    if (await confirmDialog('Xoá câu này? Người kể sẽ không còn câu trả lời soạn sẵn này.')) await run(`${prefix}delete`, () => api.deleteStorytellingItem(storyId, item.itemId));
  }

  return (
    <form className="stw-detail" onSubmit={event => {
      event.preventDefault();
      if (canSave) void run(`${prefix}save`, () => api.updateStorytellingItem(storyId, item.itemId, text.trim(), phrasesChanged ? parsePhrases(asked) : undefined));
    }}>
      <header className="stw-head">
        <h4>{storytellingItemLabel(item)}</h4>
        <ItemState item={item} />
        <small>{label} · Cảnh {item.sceneIndex + 1} · {item.origin === 'ai' ? 'AI soạn' : item.origin === 'manual' ? 'Bạn tự viết' : 'Câu mẫu'}</small>
      </header>

      <label className="stw-field">Người kể nói
        <textarea className="inp" rows={3} maxLength={300} required value={text} disabled={!canEdit} onChange={e => setText(e.target.value)} />
      </label>

      {!item.audioUrl || !item.sourceMatches
        ? <p className="sub">{item.audioStatus === 'Failed' ? 'Tạo giọng đọc thất bại.' : 'Câu này cần tạo giọng đọc.'}</p>
        : brokenUrl === item.audioUrl
          ? <p className="notice warn" role="status" data-inline-notice>Không mở được giọng đọc, có thể đường dẫn nghe đã hết hạn. Bấm “Tải lại” ở phía trên để lấy đường dẫn mới.</p>
          : <audio key={item.audioUrl} controls preload="none" src={item.audioUrl} aria-label="Nghe thử câu này" onError={() => setBrokenUrl(item.audioUrl)} />}

      {isQuestion && !confirmed && <PhrasesField value={asked} disabled={!canEdit} onChange={setAsked} />}
      {(group === 'character' || (isQuestion && confirmed)) && phrases.length > 0 && (
        <div className="stw-phrases">
          <h5>{group === 'question' ? 'Bé có thể hỏi' : 'Tên gọi của nhân vật'}</h5>
          <ul>{phrases.map(phrase => <li key={phrase}>{phrase}</li>)}</ul>
        </div>
      )}
      {item.triggerRatio != null && <p className="sub">Người kể mời khi đã đọc {Math.round(item.triggerRatio * 100)}% đoạn, chờ bé {(item.timeoutMs ?? 7000) / 1000} giây. Bé có thể bỏ qua và nghe tiếp.</p>}

      {sceneText && <section className="stw-evidence" aria-label="Nội dung cảnh">
        <h5>Nội dung cảnh {item.sceneIndex + 1} để đối chiếu</h5>
        <blockquote>{sceneText}</blockquote>
      </section>}

      {!confirmed && (
        <footer className="stw-actions">
          {error?.action.startsWith(prefix) && <p className="notice err" role="alert" data-inline-notice>{error.text}</p>}
          {textChanged && <p className="sub" role="status">Sau khi lưu, hãy bấm “Tạo lại giọng đọc” để câu này có giọng mới.</p>}
          <div>
            <button type="submit" className="btn btn-s" disabled={!canSave}><Save className="ic" aria-hidden />{action === `${prefix}save` ? 'Đang lưu…' : 'Lưu thay đổi'}</button>
            <button type="button" className="btn btn-s" disabled={!canEdit || changed} onClick={() => void run(`${prefix}voice`, () => api.regenerateStorytellingItem(storyId, item.itemId))}>
              <RefreshCw className="ic" aria-hidden />{action === `${prefix}voice` ? 'Đang tạo giọng…' : 'Tạo lại giọng đọc'}
            </button>
            {isDeletableStorytellingItem(item.partKey ?? '') && (
              <button type="button" className="btn btn-no stw-delete" disabled={!canEdit} onClick={() => void remove()}><Trash2 className="ic" aria-hidden />Xoá</button>
            )}
          </div>
        </footer>
      )}
    </form>
  );
}
