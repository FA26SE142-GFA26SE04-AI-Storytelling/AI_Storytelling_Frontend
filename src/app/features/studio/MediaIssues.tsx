'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, Image as ImageIcon, Play, RefreshCw, Square, Volume2 } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import { DEFAULT_LISTENING_ICON, LISTENING_TYPE_ICON, LISTENING_TYPE_LABEL } from '@/app/features/learning/listeningLabels';
import { aiStoryCreationService as api } from '@/app/services/aiStoryCreationService';
import { listeningProgressRows } from '@/app/features/story-workflow/studioMediaState';
import type { ListeningMediaItem, MediaGenerationIssue, MediaProgressDto, StoryMediaPackage } from '@/app/types/aiStory';
import { friendlyMediaDetails, mediaIssueLabel, mediaIssueMessage, mediaIssueReason, mediaIssuesOf, mediaItemStopped, mediaWaitNotice } from '@/app/features/story-workflow/mediaIssues';
import { mediaCanRetry, mediaIsGenerating } from '@/app/features/story-workflow/mediaPackage';

/**
 * Thử lại các mục đã dừng. Backend chỉ cho tạo lại (regenerate) mục đã Ready; mục hỏng phải qua POST retry,
 * và retry chỉ nhận khi gói media, nhánh tranh hoặc nhánh giọng đọc đã Failed. `blockedReason`: lý do chưa cho bấm; null thì bấm được.
 */
export type MediaIssueRetry = {
  run: () => void;
  disabled: boolean;
  blockedReason: string | null;
};

const isWaiting = (issue: MediaGenerationIssue) => ['Pending', 'Processing'].includes(issue.status);
const timeOf = (value: string | null | undefined) => {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date : null;
};

type ListeningKind = 'image' | 'audio';

/** Hai dòng "Ảnh tương tác", "Âm thanh tương tác" của Tiến độ; bấm vào để xem và nghe thử. */
export function ListeningMediaRows({ storyId, progress }: { storyId: number; progress: MediaProgressDto | null }) {
  const [open, setOpen] = useState<ListeningKind | null>(null);
  return <>
    {listeningProgressRows(progress).map(row => {
      const Icon = row.kind === 'image' ? ImageIcon : Volume2;
      return <button key={row.kind} type="button" className="ck prep-open" aria-haspopup="dialog" title={row.kind === 'image' ? 'Xem thử ảnh tương tác' : 'Nghe thử âm thanh tương tác'} onClick={() => setOpen(row.kind)}>
        <span className={`st ${row.done ? 'ok' : 'warn'}`}>{row.done ? <Check /> : <Icon />}</span>{row.label}<small>{row.ready}/{row.required}</small><ChevronRight className="ic" aria-hidden />
      </button>;
    })}
    {open && <ListeningMediaDialog storyId={storyId} kind={open} onClose={() => setOpen(null)} />}
  </>;
}

const AUDIO_PART: Record<string, string> = {
  instruction: 'Lời hướng dẫn', prompt: 'Câu hỏi', text: 'Lời đọc', wait: 'Khi bé vừa chọn', match: 'Khi bé trả lời đúng', noMatch: 'Khi bé trả lời chưa đúng',
  hint: 'Gợi ý', feedback: 'Phản hồi', name: 'Tên nhân vật', sound: 'Âm của chữ', explanation: 'Giải thích', chain: 'Câu nối nguyên nhân và kết quả',
  sentence: 'Câu hoàn chỉnh', truthYes: 'Khi câu đúng với truyện', truthNo: 'Khi câu không đúng với truyện', thanks: 'Lời cảm ơn',
  positive: 'Mặt tốt', limitation: 'Mặt cần cân nhắc', relation: 'Giải thích quan hệ', track: 'Sự kiện trong truyện',
};
const audioPartLabel = (part: ListeningMediaItem['audio'][number]) =>
  part.optionId !== null && part.partKey === 'text' ? 'Lựa chọn' : AUDIO_PART[part.partKey.split(':')[0]] ?? 'Lời nhắc bé';
const missingLabel = (status: string) => status === 'Ready' ? 'Không mở được tệp' : ['Failed', 'ManualReview'].includes(status) ? 'Tạo bị lỗi' : 'Đang tạo';

/** Xem ảnh và nghe từng câu của các tương tác lúc nghe. `image`: chỉ các tương tác có ảnh. */
export function ListeningMediaDialog({ storyId, kind, onClose }: { storyId: number; kind: ListeningKind; onClose: () => void }) {
  const [state, setState] = useState<{ items: ListeningMediaItem[] | null; error: string | null }>({ items: null, error: null });
  const [playing, setPlaying] = useState<string | null>(null);
  const [playError, setPlayError] = useState(false);
  const player = useRef<HTMLAudioElement | null>(null);
  const [tick, setTick] = useState(0);
  const stop = useCallback(() => {
    player.current?.pause();
    player.current = null;
    setPlaying(null);
  }, []);
  useEffect(() => () => player.current?.pause(), []);
  useEffect(() => {
    const controller = new AbortController();
    void api.getListeningMedia(storyId, controller.signal).then(r => {
      if (!controller.signal.aborted) setState({ items: r.success && r.data ? r.data.items : null, error: r.success && r.data ? null : r.message || 'Không tải được ảnh và âm thanh tương tác.' });
    });
    return () => controller.abort();
  }, [storyId, tick]);
  const reload = () => { stop(); setPlayError(false); setState({ items: null, error: null }); setTick(n => n + 1); };
  // Mỗi lúc chỉ một câu phát: bấm câu khác thì câu đang phát dừng.
  const toggle = (key: string, url: string) => {
    const wasPlaying = playing === key;
    stop();
    if (wasPlaying) return;
    setPlayError(false);
    const audio = new Audio(url);
    player.current = audio;
    const fail = () => { if (player.current === audio) { stop(); setPlayError(true); } };
    audio.onended = () => { if (player.current === audio) stop(); };
    audio.onerror = fail;
    setPlaying(key);
    void audio.play()?.catch(fail);
  };
  const items = state.items?.filter(item => kind === 'audio' || item.images.length > 0);
  return <Dialog title={kind === 'image' ? 'Ảnh tương tác' : 'Âm thanh tương tác'} wide onClose={onClose}>
    {state.error ? <div className="notice err" role="alert"><p>{state.error}</p><button type="button" className="btn btn-s" onClick={reload}>Tải lại</button></div>
      : !items ? <p className="sub" role="status">Đang tải ảnh và âm thanh…</p>
      : items.length === 0 ? <p className="sub">Truyện chưa có {kind === 'image' ? 'ảnh' : 'âm thanh'} tương tác.</p>
      : <>
        {playError && <div className="notice err row" role="alert"><span className="grow">Không phát được câu này. Liên kết có thể đã hết hạn.</span><button type="button" className="btn btn-s" onClick={reload}>Tải lại</button></div>}
        <div className="lm-list">{items.map(item => {
          const Icon = LISTENING_TYPE_ICON[item.type] ?? DEFAULT_LISTENING_ICON;
          const name = LISTENING_TYPE_LABEL[item.type] ?? 'Tương tác lúc nghe';
          return <section key={item.interactionId} className="lm-item" aria-label={name}>
            <div className="lm-head"><Icon className="ic" aria-hidden /><b>{name}</b>
              {item.sceneIndex !== null && <span className="pill ai">Cảnh {item.sceneIndex + 1}</span>}
              {item.targetAge !== null && <span className="pill ai">{item.targetAge} tuổi</span>}</div>
            {item.prompt && <p className="lm-prompt">{item.prompt}</p>}
            {item.images.length > 0 && <div className="lm-images">{item.images.map(image => <figure key={image.optionId}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {image.url ? <img src={image.url} alt={`Ảnh lựa chọn: ${image.text}`} /> : <div className="lm-missing">{missingLabel(image.status)}</div>}
              <figcaption>{image.text}</figcaption>
            </figure>)}</div>}
            <ul className="lm-audio">{item.audio.map(part => {
              const key = `${item.interactionId}:${part.optionId ?? ''}:${part.partKey}`;
              const on = playing === key;
              return <li key={key}>
                <button type="button" className={`btn btn-s${on ? ' on' : ''}`} disabled={!part.url} aria-label={`${on ? 'Dừng' : 'Nghe'}: ${part.text}`} onClick={() => part.url && toggle(key, part.url)}>{on ? <Square className="ic" aria-hidden /> : <Play className="ic" aria-hidden />}</button>
                <span><small>{audioPartLabel(part)}{!part.url && ` · ${missingLabel(part.status)}`}</small>{part.text}</span>
              </li>;
            })}</ul>
          </section>;
        })}</div>
      </>}
  </Dialog>;
}

export default function MediaIssues({ progress, pack, onSelectScene, retry, skip }: {
  progress: MediaProgressDto | null; pack?: StoryMediaPackage | null; onSelectScene?: (sceneId: number, sceneIndex: number) => void;
  retry?: MediaIssueRetry;
  /** Bỏ tương tác lúc nghe bị kẹt; backend cho biết tương tác nào bỏ được. */
  skip?: { busy: boolean; note: string; run: (interactionId: number) => void };
}) {
  const issues = mediaIssuesOf(progress, pack ?? null);
  if (progress?.isReady || progress?.isGenerated) return null;
  const missingAges = progress?.missingListeningAges ?? [];
  // Thiếu bộ tương tác theo tuổi không phải lỗi tranh/giọng đọc: thử lại media sẽ tạo bổ sung các bộ còn thiếu.
  if (missingAges.length && !issues.length) {
    const ages = missingAges.join(', ');
    return <section className="media-issues" aria-label="Các mục media cần kiểm tra" aria-live="polite">
      <b>Chưa đủ bộ tương tác nghe</b>
      {progress && mediaIsGenerating(progress)
        ? <p className="notice warn">Đang tạo bổ sung bộ tương tác nghe cho bé {ages} tuổi. Tranh và giọng đọc đã có được giữ nguyên,
          gói media sẽ tự hoàn tất khi xong. Bạn không cần làm gì.</p>
        : <p className="notice err">Thiếu bộ tương tác nghe cho bé {ages} tuổi. Tranh và giọng đọc không bị ảnh hưởng.
          Bấm Thử lại để hệ thống tạo bổ sung các bộ còn thiếu.</p>}
    </section>;
  }
  // Mục của tương tác lúc nghe không nằm trong cảnh nào nên phải nêu riêng; đang tự thử lại thì chưa báo.
  const listening = progress && mediaCanRetry(progress) ? progress.listeningIssues ?? [] : [];
  const waitNotice = mediaWaitNotice(progress, Date.now());
  const waitLine = waitNotice && <p className="notice warn" role="status">{waitNotice}</p>;
  if (!issues.length && !listening.length && !progress?.errorCode) return waitLine || null;

  const waiting = issues.filter(isWaiting);
  const failed = issues.filter(issue => !isWaiting(issue));
  // Các mục đang chờ thường cùng một nguyên nhân (vd. bị giới hạn lượt): gom lại thay vì lặp một thẻ cho mỗi mục.
  const reasons = [...new Set(waiting.map(issue => mediaIssueReason(issue.errorCode)).filter((x): x is string => !!x))];
  const retryTimes = waiting.map(issue => timeOf(issue.nextRetryAt)).filter((x): x is Date => !!x).sort((a, b) => a.getTime() - b.getTime());
  // Các mục lỗi cùng một thông báo (vd. bị giới hạn lượt) gom vào một thẻ, các cảnh bị ảnh hưởng hiện thành chip.
  const failedGroups = [...failed.reduce((map, issue) => {
    const message = mediaIssueMessage(issue);
    map.set(message, [...(map.get(message) ?? []), issue]);
    return map;
  }, new Map<string, MediaGenerationIssue[]>())].map(([message, items]) => ({ message, items }));

  const title = !issues.length && !listening.length ? 'Chưa hoàn thành gói media'
    : failed.length || listening.length ? `${issues.length + listening.length} mục media cần kiểm tra`
    : `Đang hoàn thiện ${waiting.length} mục media`;
  const pick = (issue: MediaGenerationIssue) => onSelectScene
    ? <button key={issue.assetId} className="chip" onClick={() => onSelectScene(issue.sceneId, issue.sceneIndex)}>{mediaIssueLabel(issue)}</button>
    : <span key={issue.assetId} className="chip">{mediaIssueLabel(issue)}</span>;

  return <section className="media-issues" aria-label="Các mục media cần kiểm tra" aria-live="polite">
    <b>{title}</b>
    {waitLine}
    {skip?.note && <p className="notice" role="status">{skip.note}</p>}
    {listening.length > 0 && <ul>{listening.map((item, index) => <li className="notice err" key={item.assetId}>
      <p>{[item.message, mediaIssueReason(item.errorCode)].filter(Boolean).join(' ')}</p>
      {skip && item.canSkip && listening.findIndex(other => other.interactionId === item.interactionId) === index && <div className="media-chips">
        <button className="btn btn-s" disabled={skip.busy || retry?.disabled} onClick={() => skip.run(item.interactionId)}>{skip.busy ? 'Đang bỏ…' : 'Bỏ tương tác này'}</button>
      </div>}
    </li>)}</ul>}
    {issues.length || listening.length ? <>
      {waiting.length > 0 && <div className="notice warn media-wait">
        <p><strong>{waiting.length} mục đang chờ hệ thống tự thử lại</strong>{reasons.length > 0 && <> · {reasons.join(' ')}</>}</p>
        {retryTimes[0] && <small>Thử lại sớm nhất lúc {retryTimes[0].toLocaleTimeString('vi-VN')}. Bạn không cần làm gì, có thể để màn hình này mở.</small>}
        <div className="media-chips">{waiting.map(pick)}</div>
        <details><summary>Xem thêm thông tin</summary>
          <small>{friendlyMediaDetails(waiting)}</small></details>
      </div>}
      {failedGroups.length > 0 && <ul>{failedGroups.map(group => {
        const retryAt = group.items.map(issue => timeOf(issue.nextRetryAt)).filter((x): x is Date => !!x).sort((x, y) => x.getTime() - y.getTime())[0];
        return <li className="notice err" key={group.message}>
          <p>{group.message}</p>
          <div className="media-chips">{group.items.map(pick)}</div>
          {retryAt && <small>Thử lại từ {retryAt.toLocaleTimeString('vi-VN')}.</small>}
          {retry && group.items.some(issue => mediaItemStopped(issue.status)) && <>
            <div className="media-chips">
              <button className="btn btn-s" disabled={retry.disabled || !!retry.blockedReason} onClick={retry.run}>
                <RefreshCw className="ic" aria-hidden />{group.items.every(issue => issue.type === 'Illustration') ? 'Vẽ lại tranh lỗi' : 'Thử lại mục lỗi'}
              </button>
            </div>
            {retry.blockedReason && <small>{retry.blockedReason}</small>}
          </>}
          <details><summary>Xem thêm thông tin</summary>
            <small>{friendlyMediaDetails(group.items)}</small></details>
        </li>;
      })}</ul>}
    </> : <p className="notice err">{mediaIssueReason(progress?.errorCode ?? '') ?? 'Hệ thống chưa hoàn tất tạo hình ảnh và giọng đọc.'} Hiện chưa thể xác định cảnh bị ảnh hưởng, bạn vui lòng thử lại sau ít phút.</p>}
  </section>;
}
