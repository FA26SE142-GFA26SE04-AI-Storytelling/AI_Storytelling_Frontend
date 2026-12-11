'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type * as B from '@/app/types/backendContracts';
import { roadmapService } from '@/app/services/roadmapService';
import { childManualService } from '@/app/services/childManualService';
import { childAccessService } from '@/app/services/childAccessService';
import { useKidSession } from './useKidSession';
import { useChildStatus } from './useChildStatus';
import { useReadingReminders } from './useReadingReminders';
import KidHabitStrip from './KidHabitStrip';
import { KidRestOverlay, KidTimeBanner } from './KidTimeLayer';
import { isBlocking } from '@/app/lib/readingTime';
import PondBackdrop from '@/app/components/brand/PondBackdrop';
import Frog from '@/app/components/brand/Frog';
import type { ReadingContent, ReadingScene } from '@/app/types/childReading';
import ChildReadingLibrary, { type LibraryPane } from './ChildReadingLibrary';
import KidHud, { useKidRewards } from './KidHud';
import KidLobby from './KidLobby';
import KidToday from './KidToday';
import KidShelf from './KidShelf';
import KidLeaves from './KidLeaves';
import { coverFor } from '@/app/lib/storyView';
import { BookOpen, Home, Lock } from 'lucide-react';
import { usePointerPlay, usePop } from '@/app/lib/motion';
import { disabledSet, KID_FEATURE, KidFeaturesProvider, tabEnabled } from './kidFeatures';
import { kidPaneHref, kidReadHref, type KidRoute } from '@/app/kid/kidRoute';
import { showToast } from '@/app/lib/toast';

/** Bìa sách trên kệ của bé: tên truyện in trên bìa. */
function Cover({ coverUrl, title, meta, disabled, onOpen, label }: { id: number; coverUrl?: string | null; title: string; meta?: string; disabled?: boolean; onOpen?: () => void; label?: string }) {
  const canRead = !!onOpen;
  return <button className={`bk${canRead ? ' can-read' : ' cannot-read'}`} disabled={disabled || !canRead} aria-label={canRead ? `Đọc truyện ${title}` : `${title}: ${label ?? 'chưa mở'}`} onClick={onOpen}><span className="bk-cover" style={{ background: coverFor(coverUrl) }}>{canRead ? <span className="pill ok bk-badge"><BookOpen className="ic" aria-hidden />Đọc được</span> : <span className="pill draft bk-badge"><Lock className="ic" aria-hidden />{label ?? 'Chưa mở'}</span>}<span className="bk-name display">{title}</span></span>{meta && <span className="bk-meta">{meta}</span>}</button>;
}

/**
 * Truyện gia đình giao theo cách cũ (không có phiên đọc ở máy chủ): ghép lời truyện, tranh và giọng đọc đã được phụ huynh xác nhận
 * thành nội dung cho trang đọc thường của bé. Tranh/giọng chỉ lấy khi gói media đã xác nhận và đúng phiên bản.
 */
function toReadingContent(pack: B.ParentPreparationDto): ReadingContent {
  const m = pack.media;
  const mediaOk = !!m && m.isConfirmed && m.isReady && m.storyVersionId === pack.storyVersionId && m.packageRevision === pack.mediaPackageRevision;
  const media = mediaOk ? m!.scenes.slice().sort((a, b) => a.sceneIndex - b.sceneIndex) : [];
  const parts = pack.segments.slice().sort((a, b) => a.order - b.order);
  // Có tranh/giọng đã duyệt thì mỗi cảnh media là một trang (đúng số trang, đúng tranh và giọng); chưa có thì mỗi đoạn là một trang chỉ có chữ.
  const rows: { sm?: (typeof media)[number]; text: string }[] = media.length
    ? media.map((sm, i) => ({ sm, text: sm.text ?? parts[i]?.text ?? '' }))
    : parts.map(part => ({ text: part.text }));
  const scenes: ReadingScene[] = rows.map(({ sm, text }, i) => {
    const pics = (sm?.illustrations ?? []).filter(p => p.url && p.status === 'Ready').sort((a, b) => a.beatOrder - b.beatOrder);
    const audio = (sm?.audio ?? []).filter(a => a.url && a.status === 'Ready').sort((a, b) => a.segmentOrder - b.segmentOrder);
    return {
      sceneId: sm?.sceneId ?? i + 1, sceneIndex: i, text,
      illustrationUrl: pics[0]?.url ?? null,
      illustrations: pics.map(p => ({ beatOrder: p.beatOrder, startOffset: p.startOffset, endOffset: p.endOffset, url: p.url })),
      segments: audio.length
        ? audio.map(a => ({ segmentId: a.segmentId, segmentOrder: a.segmentOrder, text: a.text, audioUrl: a.url, wordTimingsJson: a.wordTimings }))
        : [{ segmentId: (sm?.sceneId ?? i + 1) * 1000, segmentOrder: 0, text, audioUrl: null, wordTimingsJson: null }],
      interaction: null, attemptedInSession: false,
    };
  });
  return { sessionId: -1, storyId: pack.storyId, title: pack.title, lesson: null, listenOnly: false, scenes, vocabulary: [] };
}

export default function ConnectedKidHome({ childId, onExit, route }: { childId: number; onExit: () => void; route: KidRoute }) {
  const router = useRouter();
  const playRef = usePointerPlay<HTMLDivElement>();
  const ended = useKidSession();
  // Giờ đọc / nghỉ mắt / giới hạn màn hình và thói quen đọc của bé, hỏi lại backend mỗi phút.
  const { readingTime, habit, refresh: refreshStatus } = useChildStatus(childId);
  const reminder = useReadingReminders(habit);
  const endedRef = usePop<HTMLElement>(ended, 0.9);
  const [roadmap, setRoadmap] = useState<B.MyRoadmapDto | null>(null);
  const [library, setLibrary] = useState<B.ParentFamilyConfirmationDto[]>([]);
  // Thư viện gia đình đã tải xong (thành công hay lỗi): đường dẫn /kid/read/<id>?family=1 chỉ tìm truyện sau đó.
  const [libraryReady, setLibraryReady] = useState(false);
  /** Truyện bé vừa bấm trong "Hành trình của bé"; ChildReadingLibrary mở đọc rồi xoá giá trị này. */
  const [startStory, setStartStory] = useState<{ storyId: number; familyConfirmationId?: number; local?: ReadingContent } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [nickname, setNickname] = useState('');
  const [revision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  // Màn nghỉ / màn chặn đang phủ lên sảnh (không tính lúc đang đọc: khi đó ChildReader tự lo).
  const resting = !ended && !reading && isBlocking(readingTime);
  // Khu bé đứng trước khi mở truyện: đóng truyện thì về đây. Cập nhật ngay lúc render (không qua effect) để lần render đang đọc đã có giá trị.
  const [backPane, setBackPane] = useState<LibraryPane>('lobby');
  if (!route.read && route.pane !== backPane) setBackPane(route.pane);
  const pane = route.read ? backPane : route.pane;
  const goPane = (p: LibraryPane) => { if (p !== route.pane || route.read) router.push(kidPaneHref(p), { scroll: false }); };
  const goRead = (storyId: number, family = false) => router.push(kidReadHref(storyId, family), { scroll: false });
  // Thư viện của bé đang tạm khóa: chỉ đọc được truyện đang mở (backend chặn mọi truyện khác bằng 403).
  const [lock, setLock] = useState<{ locked: boolean; unlockStoryId: number | null }>({ locked: false, unlockStoryId: null });
  const scope = useRef(Symbol());
  // HUD và sảnh dùng chung một lần gọi phần thưởng; tải lại khi bé đọc xong một truyện (có thể vừa nhận exp, huy hiệu).
  const [readsDone, setReadsDone] = useState(0);
  const wasReading = useRef(false);
  useEffect(() => { if (wasReading.current && !reading) { setReadsDone(n => n + 1); refreshStatus(); } wasReading.current = reading; }, [reading, refreshStatus]);
  const [disabledFeatures, setDisabledFeatures] = useState<ReadonlySet<string>>(() => disabledSet(null));
  const [featuresReady, setFeaturesReady] = useState(false);
  const bumpRewards = useCallback(() => setReadsDone(n => n + 1), []);
  const rewards = useKidRewards(childId, revision + readsDone, !disabledFeatures.has(KID_FEATURE.rewards));

  useEffect(() => {
    const controller = new AbortController(); const run = Symbol(); scope.current = run;
    setRoadmap(null); setLibrary([]); setLibraryReady(false); setErrors([]); setBusy(false); setFeaturesReady(false);
    const session = childAccessService.readSession();
    if (!session || session.childProfileId !== childId) { setErrors(['Phiên của bé không khớp hồ sơ. Hãy vào lại.']); setLibraryReady(true); return; }
    const token = session.accessToken;
    const fail = (message: string) => { if (scope.current === run) setErrors(v => [...v, message]); };
    void childAccessService.getSessionProfile(token).then(r => { if (scope.current === run) { setFeaturesReady(true); if (r.success && r.data?.childProfileId === childId) { setNickname(r.data.nickname); setDisabledFeatures(disabledSet(r.data.disabledFeatures)); } else fail(r.message || 'Phiên của bé đã thay đổi.'); } });
    void roadmapService.mine(token, controller.signal).then(r => { if (scope.current === run) { if (r.success) setRoadmap(r.data); else fail(r.message); } });
    void childManualService.library(token, controller.signal).then(r => { if (scope.current === run) { setLibraryReady(true); if (r.success) setLibrary(r.data ?? []); else fail(r.message); } });
    return () => { scope.current = Symbol(); controller.abort(); };
  }, [childId, revision]);

  // Tên truyện theo mã: lấy trong hành trình của bé (đang mở, sắp tới, đã đọc) vì API khóa chỉ trả mã truyện.
  const titleOf = (id: number | null) => id == null ? undefined : [...(roadmap?.openStories ?? []), ...(roadmap?.upcoming ?? []), ...(roadmap?.done ?? [])].find(s => s?.storyId === id)?.title ?? undefined;

  /** true = đã mở được (hoặc việc đã bị thay thế, không cần làm gì thêm); false = thất bại, lỗi đã ghi vào `errors`. */
  const openManual = async (confirmation: B.ParentFamilyConfirmationDto): Promise<boolean> => {
    if (busy) return false;
    setBusy(true); const run = scope.current;
    const token = childAccessService.readSession()?.accessToken ?? '';
    const r = await childManualService.package(token, confirmation.confirmationId);
    if (scope.current !== run) return true;
    setBusy(false);
    if (r.success && r.data && r.data.isReady && r.data.childProfileId === childId && r.data.storyVersionId === confirmation.storyVersionId) {
      // Giao theo gói: đọc bằng trang đọc thường của bé (tranh, giọng đọc, quiz, từ vựng, lưu vị trí). Cách giao cũ chỉ có trang xem đơn giản.
      if (r.data.parentStoryPackageId) setStartStory({ storyId: confirmation.storyId, familyConfirmationId: confirmation.confirmationId });
      else setStartStory({ storyId: confirmation.storyId, local: toReadingContent(r.data) });
      return true;
    }
    setErrors(v => [...v, r.message || 'Truyện chưa sẵn sàng hoặc quyền đọc đã thay đổi.']);
    return false;
  };

  // Đường dẫn /kid/read/<id> quyết định truyện đang đọc. Mỗi đường dẫn chỉ xử lý MỘT lần (kể cả React dev chạy effect hai lần);
  // truyện thất bại thì đưa bé về khu trước, không mở lại.
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!route.read) { handled.current = null; return; }
    const { storyId, family } = route.read;
    const key = `${storyId}:${family}`;
    if (handled.current === key) return;
    if (!family) { handled.current = key; setStartStory({ storyId }); return; }
    if (!libraryReady || busy) return;
    handled.current = key;
    const match = library.find((c) => c.storyId === storyId);
    const back = kidPaneHref(backPane);
    if (!match) { showToast('Truyện này chưa có trong thư viện gia đình của bé.', 'info'); router.replace(back, { scroll: false }); return; }
    void openManual(match).then((ok) => { if (!ok) router.replace(back, { scroll: false }); });
    // openManual/router đổi mỗi lần render; `handled` đã chặn xử lý lặp.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.read, libraryReady, busy, library, backPane]);

  // Bố mẹ vừa tắt khu này: đưa bé về sảnh.
  useEffect(() => {
    if (featuresReady && !route.read && !tabEnabled(route.pane, disabledFeatures)) router.replace('/kid', { scroll: false });
  }, [featuresReady, route.read, route.pane, disabledFeatures, router]);

  return (
    <KidFeaturesProvider disabled={disabledFeatures} ready={featuresReady}>
    <div ref={playRef} className={`kid${reading ? ' kid-focus' : ''}`} role="dialog" aria-label="Chế độ của bé">
      {!reading && <PondBackdrop rich playful />}
      {!reading && !resting && <KidLeaves />}
      {!reading && (
        <KidHud
          rewards={rewards}
          pane={pane}
          onPane={goPane}
          showDock={!ended && pane !== 'lobby'}
          onExit={onExit}
          onRewards={() => goPane('rewards')}
          readingTime={readingTime}
        />
      )}
      <div className="kscroll">
        <div className="khome">
          {ended ? (
            <section ref={endedRef} className="ksection kid-ended" role="status">
              <Frog mood="idle" size={150} />
              <h2 className="display">Phiên đọc đã kết thúc</h2>
              <p>Bé nhờ bố mẹ mở lại nhé.</p>
              <button className="btn btn-p" onClick={onExit}><Home className="ic" aria-hidden />Về với bố mẹ</button>
            </section>
          ) : (
            <>
              {!reading && <KidTimeBanner status={readingTime} />}
              {!reading && <KidHabitStrip habit={habit} reminder={reminder.message} onDismissReminder={reminder.dismiss} />}
              {resting && isBlocking(readingTime) && <KidRestOverlay status={readingTime} onDone={refreshStatus} onExit={onExit} />}
              <ChildReadingLibrary
                key={childId}
                childId={childId}
                pane={pane}
                readUrl={!!route.read}
                onOpenStory={(id) => goRead(id)}
                onReadClosed={(toRewards) => router.replace(toRewards ? kidPaneHref('rewards') : kidPaneHref(backPane), { scroll: false })}
                story={startStory}
                onStoryOpened={() => setStartStory(null)}
                unlockTitle={titleOf(lock.unlockStoryId)}
                onLockChange={setLock}
                onReadingChange={setReading}
                onTimeBlocked={refreshStatus}
                onExit={onExit}
                onRewardsChange={bumpRewards}
                lobby={
                  <KidLobby
                    roadmap={roadmap}
                    nickname={nickname}
                    busy={busy}
                    rewards={rewards}
                    familyStories={library}
                    onRead={(storyId) => goRead(storyId)}
                    onOpenLibrary={() => goPane('library')}
                    onRewards={() => goPane('rewards')}
                    onJourney={() => goPane('journey')}
                    childId={childId}
                    onNotebook={() => goPane('notebook')}
                    onOpenFamily={(c) => goRead(c.storyId, true)}
                  />
                }
                journey={
                  <KidToday
                    roadmap={roadmap}
                    nickname={nickname}
                    busy={busy}
                    onRead={(storyId) => goRead(storyId)}
                    onOpenLibrary={() => goPane('library')}
                  />
                }
                libraryExtra={
                  library.length > 0 ? (
                    <KidShelf title="Truyện gia đình dành cho bé" icon={Home} tone="gold" hasMore={false}>
                      {library.map(c => (
                        <Cover
                          key={c.confirmationId}
                          id={c.storyId}
                          title={c.title || "Truyện gia đình #" + c.storyId}                          disabled={busy}
                          onOpen={() => goRead(c.storyId, true)}
                        />
                      ))}
                    </KidShelf>
                  ) : null
                }
              />
              {!reading && (
                <>
                  {errors.map((e, i) => <p className="notice err" role="alert" key={i}>{e}</p>)}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
    </KidFeaturesProvider>
  );
}
