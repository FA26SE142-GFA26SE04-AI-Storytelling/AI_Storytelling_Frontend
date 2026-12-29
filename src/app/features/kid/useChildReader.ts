'use client';
import { useEffect, useRef, useState } from 'react';
import { childReadingService as api, childNotebookService as notebook } from '@/app/services/childReadingService';
import type * as D from '@/app/types/childReading';
import type { ApiResponse } from '@/app/types/auth';
import { confirmDialog } from '@/app/lib/confirm';
import { subscribeChildActivity } from '@/app/services/notificationRealtime';
import { prefetchMedia } from '@/app/lib/useAuthedMediaUrl';
import { scenePictures } from './scenePictures';
import { isOffline } from './wakeCalls';
import { blockedStateOf } from '@/app/lib/readingTime';
import { isNarrating } from '@/app/lib/kidActivity';
import type { ReadingTimeStatus } from '@/app/types/readingSchedule';

/**
 * Bộ nhớ tạm đường dẫn tranh/giọng đọc theo cảnh (sống đến khi tải lại trang). Mỗi lần mở truyện backend vẫn cấp phiên đọc mới
 * nên phải gọi lại start + content; nhưng đường dẫn media là URL có chữ ký, đổi mỗi lần gọi thì trình duyệt phải tải lại.
 * Dùng lại đường dẫn cũ (còn trong 5 phút) để trình duyệt lấy ảnh/tiếng từ bộ nhớ của nó.
 */
const MEDIA_CACHE = new Map<number, { illustrationUrl: string | null; audio: Record<number, string | null>; at: number }>();
const MEDIA_TTL_MS = 5 * 60_000;
export function isProxyMediaUrl(url: string | null | undefined): boolean {
  return !!url && url.includes('/child/manual-stories/');
}
export function reuseMedia(content: D.ReadingContent): D.ReadingContent {
  const now = Date.now();
  return { ...content, scenes: content.scenes.map(scene => {
    const hasProxyMedia = isProxyMediaUrl(scene.illustrationUrl) || scene.segments.some(g => isProxyMediaUrl(g.audioUrl));
    if (hasProxyMedia) return scene;
    const hit = MEDIA_CACHE.get(scene.sceneId);
    if (hit && now - hit.at < MEDIA_TTL_MS) {
      return { ...scene, illustrationUrl: hit.illustrationUrl ?? scene.illustrationUrl, segments: contentSceneSegments(scene, hit.audio) };
    }
    MEDIA_CACHE.set(scene.sceneId, { illustrationUrl: scene.illustrationUrl, audio: Object.fromEntries(scene.segments.map(g => [g.segmentOrder, g.audioUrl])), at: now });
    return scene;
  }) };
}
function contentSceneSegments(scene: D.ReadingScene, audio: Record<number, string | null>) {
  return scene.segments.map(g => ({ ...g, audioUrl: audio[g.segmentOrder] ?? g.audioUrl }));
}

/**
 * Người duyệt xác nhận lại bộ câu đáp khi bé đang đọc: máy chủ từ chối bản cũ (409). Tải bản mới rồi gửi lại đúng một lần,
 * nếu không bé hỏi gì cũng im lặng cho tới khi mở lại truyện. `reload` trả null khi không tải được.
 */
export async function sendWithFreshPackage<T>(
  send:(revision:number|null|undefined)=>Promise<ApiResponse<T>>, revision:number|null|undefined, reload:()=>Promise<number|null|undefined>,
): Promise<ApiResponse<T>> {
  const first=await send(revision);
  if (first.success || first.status!==409) return first;
  const fresh=await reload();
  return fresh==null||fresh===revision ? first : send(fresh);
}

/** Bé "Nghe là chính" và truyện có giọng kể: mở truyện là tự kể, bé không phải bấm loa. */
const narratesOnOpen = (session:D.ReadingStarted|null, content:D.ReadingContent|null) =>
  session?.preferredReadingMode==='ListenFirst' && !!content?.scenes.some(s=>s.segments.some(g=>!!g.audioUrl));

/** onTimeBlocked: gọi khi backend chặn mở truyện vì giờ đọc (READING_TIME_*), để trang của bé hỏi lại trạng thái ngay. */
/** Chờ file đọc bài học tối đa chừng này lúc bé đọc xong. */
const LESSON_WAIT_MS = 2_500;

export function useChildReader(token:string, onLibrary:()=>void, onTimeBlocked?:()=>void) {
  const [session,setSession] = useState<D.ReadingStarted|null>(null);
  const [content,setContent] = useState<D.ReadingContent|null>(null);
  const [page,setPage] = useState(1);
  const [mode,setMode] = useState<D.ReadingMode>('ReadFirst');
  const [definition,setDefinition] = useState<D.VocabularyDefinition|null>(null);
  const [busy,setBusy] = useState(false);
  /** Phiên đọc đã kết thúc ở máy chủ (409): khoá tới khi mở lại truyện. */
  const [ended,setEnded] = useState(false);
  /** Không tới được máy chủ: khoá tạm, tự mở lại khi máy chủ trả lời. */
  const [offline,setOffline] = useState(false);
  const blocked = ended || offline;
  const [done,setDone] = useState(false);
  const [completed,setCompleted] = useState<D.ReadingCompleted|null>(null);
  const [note,setNote] = useState('');
  /** Trạng thái giờ đọc mới nhất từ signal (nghỉ mắt, sắp hết giờ…); null khi chưa có hoặc đã rời truyện. */
  const [timeStatus,setTimeStatus] = useState<ReadingTimeStatus|null>(null);
  /** Tăng lên để hỏi lại signal ngay (ví dụ vừa hết giờ nghỉ mắt). */
  const [nudge,setNudge] = useState(0);
  /** Tương tác bé đã trả lời trong phiên này (backend cũng đánh dấu attemptedInSession khi mở lại). */
  const [attempted,setAttempted] = useState<number[]>([]);
  const scope = useRef(0), lock = useRef(false);
  const replaying = useRef<number[]>([]);
  /** Mã của thao tác đang giữ khóa; thao tác cũ xong muộn (phiên đã đổi) chỉ được nhả khóa nếu chưa có thao tác mới giữ. */
  const ticket = useRef(0);
  const activeSeconds=useRef(0);
  const close = () => { scope.current++; ticket.current++; lock.current=false; setBusy(false); setContent(null); setSession(null); setDefinition(null); setTimeStatus(null); onLibrary(); };
  /** Thoát khi chưa đọc xong thì hỏi lại; tiến độ vẫn được lưu. */
  const leave = async () => { if (!done && !completed && !await confirmDialog('Bé muốn thoát truyện?')) return; close(); };
  // Đổi phiên bé hoặc gỡ màn: bỏ kết quả đang chờ và nhả khóa. React (dev) gỡ rồi gắn lại màn ngay lúc mở,
  // nếu không nhả khóa thì lần mở truyện chạy lại bị chặn còn lần đầu bị bỏ, truyện giao từ phụ huynh không bao giờ hiện.
  useEffect(() => () => { scope.current++; ticket.current++; lock.current=false; }, [token]);
  useEffect(()=>{
    if(!content||done)return;
    const timer=setInterval(()=>{if(document.visibilityState==='visible'&&document.hasFocus())activeSeconds.current=Math.min(600,activeSeconds.current+1);},1000);
    return ()=>clearInterval(timer);
  },[content,done]);
  // Reading permission can be revoked independently of the child login session.
  useEffect(() => {
    // Phiên tại chỗ (truyện gia đình giao theo cách cũ, không có phiên đọc ở máy chủ): không hỏi tín hiệu.
    if (!session || session.sessionId < 0) return;
    const controller = new AbortController(); let running=false;
    const check = async () => {
      if (running) return; running=true;
      const r = await api.signal(token,session.sessionId,controller.signal); running=false;
      if (controller.signal.aborted) return;
      if (r.success && r.data?.shouldExit || r.status===401 || r.status===403 || r.status===404) {
        scope.current++; ticket.current++; lock.current=false; setBusy(false); setContent(null); setSession(null); setDefinition(null); setTimeStatus(null);
        setNote(r.data?.message || r.message || 'Truyện này đang nghỉ một chút, mình đọc truyện khác nhé!'); onLibrary();
      } else if (!r.success) setNote(r.message);
      else { setOffline(false); setTimeStatus(r.data?.readingTime ?? null); }
    };
    // Tab ẩn và không phát giọng đọc: bé không đọc nên không hỏi. Bé quay lại thì hỏi ngay, kịp đóng truyện đã bị thu hồi hoặc hết giờ.
    const onVisible = () => { if (document.visibilityState==='visible') void check(); };
    void check(); const timer=setInterval(() => { if (document.visibilityState==='visible' || isNarrating()) void check(); },8000);
    document.addEventListener('visibilitychange',onVisible);
    return () => { controller.abort(); clearInterval(timer); document.removeEventListener('visibilitychange',onVisible); };
  },[token,session,onLibrary,nudge]);
  // Phụ huynh cất truyện vào thùng rác: backend ngắt phiên và đẩy tín hiệu SignalR tới bé để thoát ngay, không chờ vòng hỏi 8 giây.
  const sessionStoryId = useRef<number | null>(null);
  useEffect(() => { sessionStoryId.current = session?.storyId ?? null; },[session]);
  useEffect(() => subscribeChildActivity(token, event => {
    if (event.topic !== 'child_story' || event.action !== 'story_trashed') return;
    if (sessionStoryId.current !== null && event.storyId === sessionStoryId.current) {
      scope.current++; ticket.current++; lock.current=false; setBusy(false); setContent(null); setSession(null); setDefinition(null); setTimeStatus(null);
      setNote('Ba mẹ vừa cất truyện này vào thùng rác. Mình đọc truyện khác nhé!');
      onLibrary(); // chỉ quay về thư viện khi đúng truyện đang đọc; truyện khác không làm gián đoạn bé
    }
  }),[token,onLibrary]);
  const execute = async <T,>(call:()=>Promise<ApiResponse<T>>, apply:(data:T)=>void) => {
    if (lock.current || blocked) return false;
    lock.current=true; setBusy(true); setNote(''); const run=scope.current; const mine=++ticket.current;
    const r=await call();
    // Luôn nhả khóa khi xong, kể cả lúc phiên đã đổi giữa chừng (vd. token làm mới): trước đây thoát sớm mà không nhả nên khóa kẹt
    // và mọi nút (kể cả "Bé đã đọc xong") im lặng không làm gì dù không bị tắt.
    if (ticket.current===mine) { lock.current=false; setBusy(false); }
    if (run!==scope.current) return false;
    if (!r.success || r.data===null) {
      setNote(r.message || 'Chưa nhận được kết quả. Hãy về thư viện để tải lại.');
      if (r.status===409) setEnded(true);
      else if (isOffline(r.status)) setOffline(true);
      if (r.status===401 || r.status===403 || r.status===404) { setContent(null); setSession(null); onLibrary(); }
      return false;
    }
    apply(r.data); return true;
  };
  const open = async (target:D.ReadingStart, targetPage?:number): Promise<{ ok: boolean; code?: string }> => {
    if (lock.current) return { ok: false };
    setEnded(false); setOffline(false); setDone(false); setCompleted(null); setContent(null); setSession(null); setDefinition(null); setAttempted([]);
    activeSeconds.current=0;
    lock.current=true; setBusy(true); setNote(''); const run=++scope.current; const mine=++ticket.current;
    // Lần mở bị thay thế giữa chừng vẫn phải nhả khóa nếu chưa có thao tác mới giữ, kẻo mọi lần mở sau bị chặn.
    const release = () => { if (ticket.current===mine) { lock.current=false; setBusy(false); } };
    const started=await api.start(token,target);
    if (run!==scope.current) { release(); return { ok: false }; }
    if (!started.success || !started.data || target.storyId != null && started.data.storyId!==target.storyId) {
      const code = started.errors?.[0];
      lock.current=false; setBusy(false);
      if (code !== 'FAMILY_STORY_TEXT_ONLY') setNote(started.message || 'Không mở được truyện.');
      if (blockedStateOf(started.errors)) onTimeBlocked?.();
      return { ok: false, code };
    }
    const loaded=await api.content(token,started.data.sessionId);
    if (run!==scope.current) { release(); return { ok: false }; }
    lock.current=false; setBusy(false);
    if (!loaded.success || !loaded.data || loaded.data.sessionId!==started.data.sessionId || loaded.data.storyId!==started.data.storyId) { setNote(loaded.message || 'Nội dung không khớp phiên đọc.'); return { ok: false }; }
    const desired=targetPage ?? started.data.lastPage;
    setPage(loaded.data.scenes.some(s=>s.sceneIndex+1===desired)?desired:(loaded.data.scenes[0]?.sceneIndex ?? 0)+1);
    // Lần đọc mới ghi theo cài đặt của bé; đọc tiếp phiên dở thì giữ "Nghe là chính" nếu trong phiên bé đã nghe.
    setMode(narratesOnOpen(started.data,loaded.data)||started.data.resumed&&started.data.lastReadingMode==='ListenFirst'?'ListenFirst':'ReadFirst');
    setSession(started.data); setContent(reuseMedia(loaded.data));
    return { ok: true };
  };
  // Tải sẵn tranh và giọng đọc của cảnh đang đọc và cảnh kế tiếp để lật trang không phải chờ.
  // Mọi tranh của cảnh (truyện mới có nhiều tranh mỗi cảnh) và giọng đọc đầu cảnh; URL cần token vào bộ nhớ chung của useAuthedMediaUrl.
  const warm = useRef<(HTMLImageElement | HTMLAudioElement | null)[]>([]);
  useEffect(()=>{
    if(!content)return;
    const at=content.scenes.findIndex(s=>s.sceneIndex+1===page);
    const items:(HTMLImageElement | HTMLAudioElement | null)[]=[];
    for(const scene of [content.scenes[at],content.scenes[at+1]]){
      if(!scene)continue;
      for(const p of scenePictures(scene))items.push(prefetchMedia(p.url));
      items.push(prefetchMedia(scene.segments.find(g=>g.audioUrl)?.audioUrl,'audio'));
    }
    warm.current=items;
  },[content,page]);
  /** Lưu tự động khi lật cảnh / đổi chế độ: thành công thì im lặng (không toast mỗi lần lật trang), lỗi vẫn báo qua execute. */
  const save = async (nextPage=page, nextMode=mode) => {
    if (!session || done) return false;
    if (session.sessionId < 0) { setPage(nextPage); setMode(nextMode); return true; }
    const seconds=activeSeconds.current;
    return execute(()=>api.progress(token,session.sessionId,{page:nextPage,readingMode:nextMode,addedSeconds:seconds}),r=>{ activeSeconds.current=Math.max(0,activeSeconds.current-seconds);setPage(r.page); setMode(r.readingMode==='ListenFirst'?'ListenFirst':'ReadFirst'); });
  };
  /**
   * File đọc bài học thường tạo xong sau khi bé đã mở truyện: hỏi lại lúc đọc xong để bé nghe đúng giọng kể, không phải giọng máy.
   * Chờ có hạn; chưa có thì giữ nội dung cũ.
   */
  const freshLesson = async () => {
    if (!session || !content?.lessonMessage) return null;
    let timer = 0;
    const late = new Promise<null>(resolve => { timer = window.setTimeout(()=>resolve(null), LESSON_WAIT_MS); });
    const loaded = await Promise.race([api.content(token, session.sessionId).catch(()=>null), late]);
    window.clearTimeout(timer);
    const fresh = loaded?.data;
    if (!fresh?.lessonAudioUrl || fresh.sessionId !== session.sessionId || fresh.lessonMessage !== content.lessonMessage) return null;
    return { lessonAudioUrl: fresh.lessonAudioUrl, lessonWordTimingsJson: fresh.lessonWordTimingsJson };
  };
  const complete = async () => {
    // Đọc xong không mất gì (đọc lại được) nên không hỏi lại; lời chúc nằm trong popup nên không cần toast.
    if (!session || done || !await save()) return;
    if (session.sessionId < 0) { setDone(true); setNote('Bé đã đọc xong truyện!'); return; }
    const lesson = freshLesson();
    let voice: Awaited<typeof lesson> = null;
    await execute(async ()=>{ const r=await api.complete(token,session.sessionId); voice=await lesson; return r; },
      r=>{ if (voice) setContent(c=>c?{...c,...voice}:c); setDone(true);setCompleted(r);onLibrary();});
  };
  /** "Chỉ nghe truyện": bật thì app không dừng lại để hỏi tương tác. */
  // Trước giờ ngủ (EP-07) luôn coi như Chỉ nghe: không dừng hỏi bài, không tự mở micro.
  const listenOnly = content?.storytellingBedtimeMode === true || (session?.listenOnly ?? content?.listenOnly ?? false);
  const flag = async (kind:'bookmark'|'favorite'|'listenOnly') => {
    if (!session || session.sessionId < 0) return;
    const call = kind==='bookmark' ? api.bookmark(token,session.sessionId,!session.isBookmarked)
      : kind==='favorite' ? api.favorite(token,session.sessionId,!session.isFavorited)
      : api.listenOnly(token,session.sessionId,!listenOnly);
    await execute(()=>call,r=>setSession(s=>s?{...s,...r}:s));
  };
  /** Tương tác đang chờ bé trả lời ở cảnh này (chưa thử, và bé không bật "chỉ nghe"). */
  const pending = (scene:D.ReadingScene) => !!scene.interaction && !scene.attemptedInSession && !attempted.includes(scene.interaction.id) && !listenOnly;
  /** Gửi câu trả lời; trả về kết quả của backend hoặc null khi gửi không được. */
  /** onInvalid: Backend trả 400 (vd. câu Đúng/Sai đã xong ở lần mở trước) thì gọi hàm này thay vì báo lỗi. */
  const attempt = async (interactionId:number, body:D.ListeningAttemptRequest, onInvalid?:()=>void) => {
    if (!session || session.sessionId < 0) return null;
    const box:{value:D.ListeningAttemptResult|null; invalid:boolean} = {value:null,invalid:false};
    await execute(async()=>{
      const res=await api.attempt(token,session.sessionId,interactionId,body);
      if(!res.success&&res.status===400&&onInvalid){ box.invalid=true; return {...res,success:true,data:{} as D.ListeningAttemptResult}; }
      return res;
    },r=>{ if(box.invalid)return; box.value=r; setAttempted(v=>v.includes(interactionId)?v:[...v,interactionId]); });
    if (box.invalid) onInvalid?.();
    return box.value;
  };
  /** Bé chưa xong mà đi nghe lại cảnh (Sắp xếp sai): bỏ đánh dấu đã thử để cuối cảnh hỏi lại, không thì bé kẹt. */
  const reask = (interactionId:number) => setAttempted(v => v.filter(x => x !== interactionId));
  /**
   * Bé nghe lại cảnh (bấm nghe lại hoặc quay về cảnh) có tương tác đã xong: backend mở vòng làm mới (giữ lịch sử, vòng mới không tính điểm),
   * rồi tải lại tương tác của cảnh đó để cuối cảnh hỏi lại.
   */
  const replay = async (scene:D.ReadingScene) => {
    const id = scene.interaction?.id;
    if (!session || id == null || listenOnly || replaying.current.includes(id) || !(scene.attemptedInSession || attempted.includes(id))) return;
    const run = scope.current;
    replaying.current.push(id);
    try {
      const res = await api.replayInteraction(token, session.sessionId, id);
      if (!res.success || run !== scope.current) return;
      const loaded = await api.content(token, session.sessionId);
      if (run !== scope.current || !loaded.success || !loaded.data || loaded.data.sessionId !== session.sessionId) return;
      const fresh = loaded.data.scenes.find(s => s.sceneId === scene.sceneId);
      setAttempted(v => v.filter(x => x !== id));
      setContent(c => c && fresh ? { ...c, scenes: c.scenes.map(s => s.sceneId === scene.sceneId ? { ...s, interaction: fresh.interaction, attemptedInSession: fresh.attemptedInSession } : s) } : c);
    } finally {
      replaying.current = replaying.current.filter(x => x !== id);
    }
  };
  /** CharacterTrial, WhatIf: lưu ghi âm câu bé tự nói (gửi trước attempt freeVoice = true). */
  const freeAnswer = async (interactionId:number, audio:Blob) => {
    if (!session || session.sessionId < 0) return { success:false, status:400, message:'Truyện này chưa dùng được phần này.', data:null };
    return api.freeAnswer(token, session.sessionId, interactionId, audio);
  };
  const lookup = async (id:number) => { if(session && session.sessionId >= 0) {setDefinition(null); await execute(()=>api.definition(token,session.sessionId,id),setDefinition);} };
  const ensureVocabularyAudio = async (id:number): Promise<string|null> => {
    const known = (definition?.vocabularyId===id && definition.audioUrl) || content?.vocabulary.find(v=>v.id===id)?.audioUrl || null;
    if (known) return known;
    if (!session || session.sessionId < 0 || blocked) return null;
    const run = scope.current;
    const res = await api.vocabularyAudio(token, session.sessionId, id);
    if (run !== scope.current || !res.success || !res.data?.audioUrl) return null;
    const url = res.data.audioUrl;
    setContent(c=>c?{...c,vocabulary:c.vocabulary.map(v=>v.id===id?{...v,audioUrl:url}:v)}:c);
    setDefinition(d=>d&&d.vocabularyId===id?{...d,audioUrl:url}:d);
    return url;
  };
  const collect = async () => { if(session&&definition) await execute(()=>notebook.collect(token,session.sessionId,definition.vocabularyId),()=>setDefinition(d=>d?{...d,isCollected:true}:d)); };
  const event = async (type:D.ReadingEvent, payload?:string) => {
    if (!session || session.sessionId < 0 || blocked || done) return;
    const run=scope.current; const r=await api.event(token,session.sessionId,type,payload);
    if(run===scope.current&&!r.success)setNote(r.message);
  };
  const readAloud = async (segmentId:number, audio:Blob) => {
    if (!session || session.sessionId < 0) return { success:false, status:400, message:'Truyện này chưa dùng được phần này.', data:null };
    return api.readAloud(token, session.sessionId, segmentId, audio);
  };
  const readAloudPractice = async (interactionId:number, audio:Blob, lineId?:number) => {
    if (!session || session.sessionId < 0) return { success:false, status:400, message:'Truyện này chưa dùng được phần này.', data:null };
    return api.readAloudPractice(token, session.sessionId, interactionId, audio, lineId);
  };
  /** CharacterLetter: ghi bước đọc âm / tô chữ (chỉ sau khi đã gửi attempt chọn chữ). Lỗi thì thôi, không chặn màn đọc. */
  const listeningSteps = async (interactionId:number, body:D.ListeningStepsRequest) => {
    if (session && session.sessionId >= 0) await api.listeningSteps(token, session.sessionId, interactionId, body);
  };
  /** Mở truyện từ nội dung có sẵn (không tạo phiên đọc ở máy chủ): dùng cho truyện gia đình giao theo cách cũ. */
  const openLocal = (local:D.ReadingContent) => {
    scope.current++; ticket.current++; lock.current=false; setBusy(false);
    setEnded(false); setOffline(false); setDone(false); setCompleted(null); setDefinition(null); setAttempted([]); setNote(''); activeSeconds.current=0;
    setPage((local.scenes[0]?.sceneIndex ?? 0)+1); setMode('ReadFirst');
    setSession({sessionId:-1,storyId:local.storyId,resumed:false,lastPage:1,lastReadingMode:null,isBookmarked:false,isFavorited:false});
    setContent(local);
  };
  const reloadStorytellingPackage = async () => {
    if (!session) return null;
    const run=scope.current; const loaded=await api.content(token,session.sessionId);
    const fresh=loaded.data;
    if (run!==scope.current || !loaded.success || !fresh || fresh.sessionId!==session.sessionId) return null;
    setContent(c=>c?{...c,storytellingConversationEnabled:fresh.storytellingConversationEnabled,
      storytellingVoiceInputMode:fresh.storytellingVoiceInputMode,storytellingBedtimeMode:fresh.storytellingBedtimeMode,
      storytellingWakePhrase:fresh.storytellingWakePhrase,storytellingPackageRevision:fresh.storytellingPackageRevision,
      scenes:c.scenes.map(s=>({...s,storytellingCue:fresh.scenes.find(f=>f.sceneId===s.sceneId)?.storytellingCue}))}:c);
    return fresh.storytellingPackageRevision;
  };
  const storytellingInteract = async (body:D.StorytellingInteractRequest, signal?:AbortSignal) => {
    if (!session || blocked || done) return { success:false, status:403, message:'Phiên đọc đã tạm dừng.', data:null };
    return sendWithFreshPackage(packageRevision=>api.storytellingInteract(token, session.sessionId, {...body,packageRevision}, signal), body.packageRevision, reloadStorytellingPackage);
  };
  /** Tale vừa bị tắt trên hệ thống: ẩn Tale, truyện vẫn đọc tiếp. Bật lại thì bé mở lại truyện là thấy. */
  const closeTale = () => setContent(c=>c?{...c,storytellingConversationEnabled:false}:c);
  const storytellingPreferences = async (body:D.StorytellingPreferencesUpdate) => {
    if (!token || !session) return null;
    return api.storytellingPreferences(token, session.sessionId, body);
  };
  const storytellingInteractVoice = async (payload:{audio:Blob; clientEventId:string; turnId:string; initiator:D.StorytellingInitiator; cueId?:string|null; packageRevision?:number|null; sceneId:number; segmentId:number; playbackTimeMs:number; heardTextRatio?:number|null; currentPlaybackRate?:number; calledByName?:boolean; pagesPerScene?:number[]; currentPage?:number}, signal?:AbortSignal) => {
    if (!session || blocked || done) return { success:false, status:403, message:'Phiên đọc đã tạm dừng.', data:null };
    return sendWithFreshPackage(packageRevision=>api.storytellingInteractVoice(token, session.sessionId, {...payload,packageRevision}, signal), payload.packageRevision, reloadStorytellingPackage);
  };
  const storytellingWakeCheck = async (audio:Blob, afterReplay:boolean, signal?:AbortSignal) => {
    if (!session || blocked || done) return { success:false, status:403, message:'Phiên đọc đã tạm dừng.', data:null };
    return api.storytellingWakeCheck(token, session.sessionId, audio, afterReplay, signal);
  };
  const recheckTime = () => setNudge(n=>n+1);
  const autoNarrate = narratesOnOpen(session,content);
  return {openLocal,token,session,content,page,mode,autoNarrate,timeStatus:session?timeStatus:null,recheckTime,definition,busy,blocked,offline,done,completed,note,listenOnly,open,close,leave,save,complete,flag,pending,attempt,reask,replay,lookup,ensureVocabularyAudio,collect,event,readAloud,readAloudPractice,listeningSteps,freeAnswer,storytellingInteract,storytellingInteractVoice,storytellingWakeCheck,storytellingPreferences,closeTale};
}
