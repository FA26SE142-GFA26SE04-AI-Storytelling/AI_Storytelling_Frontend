'use client';

import { confirmDialog } from '@/app/lib/confirm';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { childAccessService } from '@/app/services/childAccessService';
import { childNotebookService } from '@/app/services/childReadingService';
import type { NotebookEntry, ReadingContent, ReadingStart } from '@/app/types/childReading';
import { useChildReader } from './useChildReader';
import ChildReader from './ChildReader';
import KidRewards from './KidRewards';
import KidShelves from './KidShelves';
import { DOCK_TINT, type DockTab } from './KidDock';
import IconButton from '@/app/components/IconButton';
import '@/app/styles/features/kid/child-reading.css';
import '@/app/styles/features/kid/kid-lobby.css';
import '@/app/styles/features/kid/kid-panes.css';
import Frog from '@/app/components/brand/Frog';
import { BookA, BookOpen, Trash2, Volume2 } from 'lucide-react';
import { useAuthedMediaUrl } from '@/app/lib/useAuthedMediaUrl';
import { showToast } from '@/app/lib/toast';
import { useRiseIn } from '@/app/lib/motion';
import PaneSwap from './PaneSwap';
import { KID_FEATURE, KidFeatureOff, tabEnabled, useKidDisabledFeatures } from './kidFeatures';

export type LibraryPane = DockTab;

const PANE_ORDER: readonly LibraryPane[] = [
  'lobby', 'library', 'journey', 'notebook', 'rewards',
];

function NotebookWordListenButton({ term, url }: { term: string; url: string }) {
  const media = useAuthedMediaUrl(url);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => { audioRef.current?.pause(); audioRef.current = null; }, []);
  return (
    <IconButton
      icon={Volume2}
      label={`Nghe phát âm từ ${term}`}
      className="kid-btn3d is-sky kid-btn-sq"
      iconClassName=""
      disabled={!media.src}
      onClick={() => {
        if (!media.src) return;
        audioRef.current?.pause();
        const audio = new Audio(media.src);
        audioRef.current = audio;
        void audio.play().catch(() => { /* ignore autoplay/decode error */ });
      }}
    />
  );
}

export default function ChildReadingLibrary({
  childId,
  pane: controlledPane,
  story,
  unlockTitle,
  lobby,
  journey,
  libraryExtra,
  onStoryOpened,
  onStaticFallback,
  onLockChange,
  onOpenStory,
  onReadClosed,
  onReadingChange,
  onTimeBlocked,
  onExit,
  onRewardsChange,
  readHref,
}: {
  childId: number;
  pane?: LibraryPane;
  story?: ReadingStart | null;
  unlockTitle?: string;
  lobby?: ReactNode;
  journey?: ReactNode;
  libraryExtra?: ReactNode;
  onStoryOpened?: () => void;
  onStaticFallback?: (target: ReadingStart) => Promise<ReadingContent | null>;
  onLockChange?: (lock: { locked: boolean; unlockStoryId: number | null }) => void;
  /** Bé bấm truyện trong kệ sách / sổ tay: trang cha đổi đường dẫn sang /kid/read/<id>, rồi trả truyện về qua `story`. */
  onOpenStory?: (storyId: number) => void;
  /** Trang đọc đã đóng (thoát, đọc xong, lỗi, mở thất bại) khi đường dẫn vẫn là /kid/read: trang cha chuyển về khu trước, hoặc khu phần thưởng nếu toRewards. */
  onReadClosed?: (toRewards: boolean) => void;
  onReadingChange?: (active: boolean) => void;
  /** Backend chặn mở truyện vì giờ đọc (nghỉ mắt, giờ ngủ, hết phút, ngoài khung): trang cha hỏi lại trạng thái ngay. */
  onTimeBlocked?: () => void;
  /** Về với bố mẹ (qua cổng phụ huynh) từ màn nghỉ lúc đang đọc. */
  onExit?: () => void;
  /** Cây vừa được tưới: trang cha tải lại phần thưởng cho HUD. */
  onRewardsChange?: () => void;
  /** Đường dẫn hiện tại là /kid/read/...: đường dẫn quyết định có đang đọc hay không. */
  readHref: string | null;
}) {
  const session = childAccessService.readSession();
  const token = session?.childProfileId === childId ? session.accessToken : '';
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((v) => v + 1), []);
  const reader = useChildReader(token, refresh, onTimeBlocked);
  const reading = !!reader.content;

  // Hướng trượt theo thứ tự khu: sang phải thì trượt vào từ phải, về trái thì từ trái.
  const [nav, setNav] = useState<{ pane: LibraryPane; dir: 1 | -1 }>({
    pane: controlledPane ?? 'lobby',
    dir: 1,
  });
  const { pane, dir } = nav;

  // Đồng bộ khi pane được điều khiển từ ngoài (dock nằm trên HUD của trang cha).
  useEffect(() => {
    if (!controlledPane) return;
    setNav((cur) =>
      cur.pane === controlledPane
        ? cur
        : { pane: controlledPane, dir: PANE_ORDER.indexOf(controlledPane) >= PANE_ORDER.indexOf(cur.pane) ? 1 : -1 }
    );
  }, [controlledPane]);

  // Trang bé muốn mở khi bấm truyện từ kệ sách / sổ tay: giữ qua lần đổi đường dẫn tới lúc `story` về.
  const pendingPage = useRef<{ storyId: number; page?: number } | null>(null);
  const openStory = (storyId: number, page?: number) => { pendingPage.current = { storyId, page }; onOpenStory?.(storyId); };
  const sawActive = useRef(false);
  const openAttempt = useRef<symbol | null>(null);

  // Back hoặc chuyển sang truyện khác phải hủy cả lần mở đang chờ nội dung dự phòng.
  useEffect(() => {
    sawActive.current = false;
    if (!readHref) pendingPage.current = null;
    if (reader.content || reader.busy) reader.close();
    return () => { openAttempt.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readHref]);

  useEffect(() => {
    if (!readHref || !story) return;
    const pending = pendingPage.current;
    pendingPage.current = null;
    const page = pending && pending.storyId === story.storyId ? pending.page : undefined;
    const attempt = Symbol();
    openAttempt.current = attempt;
    void (async () => {
      const result = await reader.open(story, page);
      if (openAttempt.current !== attempt) return;
      if (!result.ok && result.code === 'FAMILY_STORY_TEXT_ONLY') {
        const fallback = await onStaticFallback?.(story);
        if (openAttempt.current !== attempt) return;
        if (fallback) {
          reader.openLocal(fallback);
          openAttempt.current = null;
          return;
        }
        showToast('Truyện chưa sẵn sàng hoặc quyền đọc đã thay đổi.', 'info');
      }
      openAttempt.current = null;
      if (!result.ok) { sawActive.current = false; onReadClosed?.(false); }
    })();
    onStoryOpened?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readHref, story?.storyId, story?.familyConfirmationId, story?.communitySubmissionId]);

  // Đóng trang đọc thì đường dẫn phải rời /kid/read (và ngược lại): đường dẫn là nguồn sự thật, Back cũng đóng trang đọc.
  useEffect(() => {
    if (!readHref || openAttempt.current || reader.busy) return;
    if (reader.content) sawActive.current = true;
    else if (sawActive.current) { sawActive.current = false; onReadClosed?.(false); }
  }, [readHref, reader.busy, reader.content, onReadClosed]);

  useEffect(() => {
    onReadingChange?.(reading);
    return () => onReadingChange?.(false);
  }, [reading, onReadingChange]);

  const disabled = useKidDisabledFeatures();
  const notebookOn = !disabled.has(KID_FEATURE.notebook);
  const [entries, setEntries] = useState<NotebookEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const removeLock = useRef(false);
  const scope = useRef(0);

  useEffect(() => {
    if (!token || !notebookOn) return;
    const controller = new AbortController();
    const run = ++scope.current;
    setEntries([]);
    setLoading(true);
    void childNotebookService.list(token, controller.signal).then((n) => {
      if (controller.signal.aborted || run !== scope.current) return;
      setLoading(false);
      if (n.success) setEntries(n.data ?? []);
      else showToast(n.message, 'err');
    });
    return () => {
      scope.current = run + 1;
      controller.abort();
    };
  }, [token, revision, notebookOn]);

  const remove = async (id: number) => {
    if (removeLock.current || !(await confirmDialog('Xóa từ này khỏi sổ tay?'))) return;
    removeLock.current = true;
    setRemoving(true);
    const run = scope.current;
    const r = await childNotebookService.remove(token, id);
    removeLock.current = false;
    setRemoving(false);
    if (run !== scope.current) return;
    if (r.success) refresh();
    else showToast(r.message, 'err');
  };

  // Note mở truyện báo bằng toast ("info" vì có cả câu trung tính như "Truyện này đang nghỉ…"). Đang đọc thì ChildReader tự hiện note; chỉ theo dõi note để không báo lại khi đóng truyện.
  useEffect(() => {
    if (reader.note && !reader.content) showToast(reader.note, 'info');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reader.note]);

  const notebookRef = useRiseIn<HTMLDivElement>('.kl-panel', [pane, loading], { delay: 70 });

  if (!token) return <p className="notice">Phiên của bé đã hết hạn. Bé nhờ bố mẹ mở lại nhé.</p>;
  // Đọc xong bấm "Trở về": về chỗ cây tri thức, cây tự được tưới bằng EXP vừa nhận.
  const finished = () => {
    sawActive.current = false;
    reader.close();
    onReadClosed?.(tabEnabled('rewards', disabled));
  };
  if (reader.content) return <ChildReader reader={reader} onExit={onExit} onFinished={finished} />;

  return (
    <section
      className="ksection kid-reading kid-with-dock"
      style={{ '--tab-tint': DOCK_TINT[pane] } as CSSProperties}
    >
      {reader.busy && !reader.content && (
        <div className="kid-loading" role="status" aria-live="polite">
          <Frog mood="think" size={96} />
          <p>Đang mở truyện…</p>
          <span className="kid-spinner" aria-hidden="true" />
        </div>
      )}
      <PaneSwap key={pane} dir={dir}>
        {pane === 'lobby' && lobby}
        {!tabEnabled(pane, disabled) && <KidFeatureOff />}
        {pane === 'library' && tabEnabled(pane, disabled) && (
          <>
            <KidShelves
              token={token}
              busy={reader.busy}
              unlockTitle={unlockTitle}
              refreshKey={revision}
              onOpen={openStory}
              onLockChange={onLockChange}
            />
            {libraryExtra}
          </>
        )}
        {pane === 'journey' && journey}
        {pane === 'notebook' && notebookOn && (
          <div ref={notebookRef}>
            <section className="kl-panel kl-words kid-notebook-panel" aria-labelledby="kid-notebook-h" aria-busy={loading}>
              <h2 id="kid-notebook-h" className="kl-head kl-words-head display"><BookA aria-hidden="true" />Từ vựng của bé</h2>
              {!loading && !entries.length && (
                <div className="kid-pane-empty">
                  <Frog mood="think" size={96} />
                  <p className="kl-words-empty">Bé chưa lưu từ nào. Gặp từ mới trong truyện thì bấm lưu nhé!</p>
                </div>
              )}
              {entries.length > 0 && (
                <ul className="kid-notebook-grid">
                  {entries.map((e, i) => (
                    <li className="kl-word" key={e.entryId} style={{ animationDelay: `${Math.min(i, 12) * 0.05}s` }}>
                      <b className="display">{e.term}</b>
                      <span>{e.definition}</span>
                      <div className="kid-word-actions">
                        {e.audioUrl && <NotebookWordListenButton term={e.term} url={e.audioUrl} />}
                        <IconButton
                          icon={BookOpen}
                          label={`Đọc lại đoạn có từ ${e.term}`}
                          className="kid-btn3d is-mint kid-btn-sq"
                          iconClassName=""
                          disabled={reader.busy}
                          onClick={() => openStory(e.storyId, e.sceneIndex == null ? undefined : e.sceneIndex + 1)}
                        />
                        <IconButton
                          icon={Trash2}
                          label={`Xóa từ ${e.term} khỏi sổ tay`}
                          className="kid-btn3d is-pink kid-btn-sq"
                          iconClassName=""
                          disabled={removing}
                          onClick={() => void remove(e.entryId)}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
        {pane === 'rewards' && tabEnabled(pane, disabled) && <KidRewards key={revision} token={token} onWatered={onRewardsChange} />}
      </PaneSwap>
    </section>
  );
}
