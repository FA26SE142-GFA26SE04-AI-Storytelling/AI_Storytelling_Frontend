'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {ArrowLeft,ChevronLeft,ChevronRight,Heart,Check,Headphones,Mic,RotateCcw,Captions,CaptionsOff,MessageCircle,Maximize,Minimize} from 'lucide-react';
import Frog from '@/app/components/brand/Frog';
import {AuthedImage} from '@/app/components/AuthedMedia';
import type {useChildReader} from './useChildReader';
import KidNarrator from './KidNarrator';
import KidCaptionStage from './KidCaptionStage';
import KidAfterReading from './KidAfterReading';
import {useDialog} from './useDialog';
import KidInteraction from './KidInteraction';
import KidStorytellingBar, {failedTurnResponse,toStorytellingTurnResponse} from './KidStorytellingBar';
import KidTale from './KidTale';
import {proactiveCueToOffer,storytellingReaderBlocked,storytellingVoiceModeAllows,useStorytellingTurn} from './useStorytellingTurn';
import {useBargeIn} from './useBargeIn';
import {HEARD_CLIP,LISTENING_CLIP,MAYBE_WINDOW_MS,clipsOfCall,createAskedPlaces,isOffline,isTaleClosed,justReplayed,taleStatus,useWakeCalls} from './wakeCalls';
import type {Clip} from './interaction/kit';
import type {ReadingScene,ReadAloudResult,ReadingSegment,StorytellingIntent} from '@/app/types/childReading';
import {Caption,vocabRanges} from './ChildReaderCaption';
import KidVocabWord from './KidVocabWord';
import {pageAt,pictureParts,scenePictures,segmentStarts,type ScenePicture} from './scenePictures';
import {useRecorder} from './useRecorder';
import KidReadAloudPractice from './KidReadAloudPractice';
import {showToast} from '@/app/lib/toast';
import {fadePage} from '@/app/lib/motion';
import {joinMonoWavs} from '@/app/lib/wav';
import { KID_FEATURE, useKidFeature } from './kidFeatures';
import { KidRestOverlay, KidTimeBanner } from './KidTimeLayer';

/**
 * Khi bé đọc xong: cảm nhận, kể lại và câu đố hiện trong cửa sổ nổi đè lên trang đọc (không tính là một trang).
 * Không có lời chúc / tiêu đề phía trên để phần nội dung rộng nhất có thể.
 * Không đóng bằng Esc để bé không lỡ tay mất phần cảm nhận; rời đi bằng nút "Trở về" (về chỗ cây tri thức để tưới).
 */
function FinishPopup({reader:r,onBack}:{reader:ReturnType<typeof useChildReader>;onBack:()=>void}) {
  const ref=useDialog<HTMLDivElement>(()=>{});
  const scenes=r.content?.scenes??[];
  // Phần đã đọc theo trang (backend cũng tính % hoàn thành theo trang); bìa = tranh đầu của truyện.
  const at=scenes.findIndex(s=>s.sceneIndex+1===r.page);
  const percent=scenes.length&&at>=0?Math.round((at+1)/scenes.length*100):100;
  const cover=scenes.length?scenePictures(scenes[0])[0]?.url??null:null;
  return <div className="kid-quiz-backdrop">
    <div className="kid-finish-dialog" role="dialog" aria-modal="true" aria-label="Bé đã đọc xong" ref={ref} tabIndex={-1}>
      {r.completed
        ?<KidAfterReading token={r.token} completed={r.completed} scenes={scenes} onLibrary={onBack} cover={cover} title={r.content?.title} content={r.content} percent={percent}
            lessonMessage={r.content?.lessonMessage} lessonAudioUrl={r.content?.lessonAudioUrl} lessonWordTimingsJson={r.content?.lessonWordTimingsJson}/>
        :<div className="kid-finish-card kid-after-card"><Frog mood="happy" size={64}/><button type="button" className="kid-btn3d is-gold" onClick={onBack}><ArrowLeft aria-hidden="true"/>Trở về</button></div>}
    </div>
  </div>;
}

/**
 * Khung tranh của cảnh (1–3 tranh xếp chồng): tranh đang hiện rõ dần, tranh cũ mờ đi.
 * Mọi tranh được tải sẵn ngay khi vào cảnh để lúc chuyển không bị chờ.
 * Hiện khung chờ nhấp nháy cho tới khi tranh đầu tải xong (tranh lỗi thì đã có ảnh mặc định).
 */
function ScenePictures({pictures,active,alt,children}:{pictures:ScenePicture[];active:number;alt:string;children?:React.ReactNode}) {
  const [ready,setReady]=useState(false);
  return <div className={`kid-story-picture${ready?'':' loading'}${pictures.length>1?' multi':''}`}>
    {pictures.map((p,i)=><span key={i} className={`kid-pic-layer${i===active?' on':''}`} aria-hidden={i!==active}>
      <AuthedImage backdrop src={p.url} alt={pictures.length>1?`${alt}, tranh ${i+1}`:alt} onLoad={()=>{if(i===0)setReady(true);}} onError={()=>{if(i===0)setReady(true);}}/>
    </span>)}
    {!ready&&<span className="kid-skeleton kid-picture-wait" role="status"><Frog mood="think" size={72}/><span>Đang mở tranh cho bé…</span></span>}
    {children}
  </div>;
}

function segmentForPart(scene: ReadingScene, part: { start: number; end: number } | null, fallbackIndex = 0): ReadingSegment | null {
  const segments = (scene.segments ?? []).slice().sort((a, b) => a.segmentOrder - b.segmentOrder);
  if (!segments.length) return null;
  if (part && segments.length > 1) {
    const starts = segmentStarts(scene);
    const found = segments.find((s, i) => {
      const sStart = starts[i] ?? 0;
      const sEnd = sStart + s.text.length;
      return (part.start >= sStart && part.start < sEnd) || (sStart >= part.start && sStart < part.end);
    });
    if (found) return found;
  }
  return segments[fallbackIndex] ?? segments[0];
}

export default function ChildReader({reader:r,onExit,onFinished}:{reader:ReturnType<typeof useChildReader>;onExit?:()=>void;/** Bé bấm "Trở về" ở popup đọc xong; không có thì chỉ đóng truyện. */onFinished?:()=>void}) {
  const voiceOn=useKidFeature(KID_FEATURE.voice);
  /** Tương tác đang hiện và việc làm tiếp sau khi bé trả lời xong (sang cảnh khác, hoàn thành truyện). */
  // Hộp "Em muốn thoát truyện?" đang mở: người kể không được nghe tiếp (ST-TC-32).
  const [leaving,setLeaving]=useState(false);
  const [ask,setAsk]=useState<{scene:ReadingScene;then:(resume:boolean,shown:boolean)=>void}|null>(null);
  /** Trang đang hiện: tranh nào (scene = sceneIndex của cảnh, i = thứ tự tranh trong cảnh). Đổi cảnh thì về tranh đầu. */
  const [pic,setPic]=useState<{scene:number;i:number}>({scene:-1,i:0});
  const captionRef=useRef<HTMLDivElement>(null);
  // Khớp ReadAloudPolicy.MaxAudioBytes của Backend: khoảng 55 giây, đủ cho một đoạn đã gộp.
  const rec=useRecorder(1_400_000);
  const recReset=rec.reset;
  const [aloudState,setAloudState]=useState<'idle'|'recording'|'busy'>('idle');
  const [aloudResult,setAloudResult]=useState<ReadAloudResult|null>(null);
  const [narratorPart,setNarratorPart]=useState(0);
  /** Giọng kể đang phát; dùng để biết có đọc tiếp sau khi bé xong tương tác hoặc sang cảnh mới không. */
  const narrating=useRef(false);
  /** Cảnh (sceneIndex) sẽ tự đọc ngay khi mở ra. */
  const [autoScene,setAutoScene]=useState<number|null>(null);
  /** Chữ giọng kể đang đọc (vị trí trong chữ của cảnh) để tô sáng theo lời kể. */
  const [readingWord,setReadingWord]=useState<{start:number;end:number}|null>(null);
  // Mỗi phiên đọc chỉ báo một lần là truyện không có tô sáng chữ.
  const noHighlightTold=useRef<number|null>(null);
  const pendingSend=useRef(false);
  const [captionOn,setCaptionOn]=useState(false);
  const [canCaption,setCanCaption]=useState(false);
  const [chromeIdle,setChromeIdle]=useState(false);
  const [narrPlaying,setNarrPlaying]=useState(false);
  /** Vị trí ký tự giọng kể đang đọc trong cảnh, để chế độ phụ đề chọn khúc. */
  const [narrAt,setNarrAt]=useState<number|null>(null);
  const [wakeAt,setWakeAt]=useState(0);
  const [narrationRate,setNarrationRate]=useState(1);
  /** Phiên đọc mà bé đã tắt nghe rảnh tay. Bố mẹ đã cho phép Rảnh tay thì vào truyện là micro tự nghe, bé không phải bấm nút. */
  const [handsFreeOffSession,setHandsFreeOffSession]=useState<number|null>(null);
  const proactiveCuesRef=useRef<Set<string>>(new Set());
  /** Các trang bé xin nghe lại còn chờ kể; bé tự lật trang thì bỏ. */
  const replayQueue=useRef<number[]>([]);
  /** Tăng lên để gắn lại giọng kể, kể từ đầu trang kể cả khi vẫn ở cảnh đang mở. */
  const [replayRun,setReplayRun]=useState(0);
  const replayPagesRef=useRef<(pages:number[])=>void>(()=>{});
  /** Lúc Tale kể lại một đoạn theo lời bé gần nhất. */
  const replayedAt=useRef<number|null>(null);
  const submittedTurnBlobRef=useRef<Blob|null>(null);
  /** Tale đã được gọi khi bé còn đang nói: các đoạn đã ghi, chờ ghép với đoạn đang nói dở. */
  const calledClips=useRef<Blob[]|null>(null);
  const c=r.content;
  const scenes=c?c.scenes.slice().sort((a,b)=>a.sceneIndex-b.sceneIndex):[];
  const found=scenes.findIndex(s=>s.sceneIndex+1===r.page);
  // Số trang không khớp cảnh nào (ví dụ vị trí đọc cũ) thì hiện cảnh đầu, không để màn hình trống.
  const index=found>=0?found:0,scene=scenes[index];
  /** Phiên đọc đã xét tự kể lúc mở. Bé "Nghe là chính" thì cảnh mở ra tự kể luôn; đặt ngay khi vẽ vì KidNarrator chỉ đọc autoStart lúc gắn vào. */
  const [openedSession,setOpenedSession]=useState<number|null>(null);
  const currentSession=c?.sessionId??null;
  if(currentSession!==openedSession){
    setOpenedSession(currentSession);
    setAutoScene(r.autoNarrate&&scene?scene.sceneIndex:null);
  }
  /** Đang nghỉ mắt: màn nghỉ phủ lên và mọi thao tác đọc tạm khoá cho tới hết giờ nghỉ. */
  const onBreak=r.timeStatus?.state==='Break';
  const disabled=r.busy||r.blocked||r.done||onBreak;
  // Giọng kể không dừng theo busy: tra nghĩa từ, lưu tiến độ, Yêu thích chỉ gọi API ngắn, không phải lý do ngắt lời kể.
  const narrDisabled=r.blocked||r.done||onBreak;
  const scenePicsList=scenes.map(s=>scenePictures(s));
  const totalPages=scenePicsList.reduce((sum,p)=>sum+p.length,0);
  let priorPics=0;
  for(let k=0;k<index;k++)priorPics+=scenePicsList[k]?.length??0;
  const pictures=scene?(scenePicsList[index]??scenePictures(scene)):[];
  const active=scene&&pic.scene===scene.sceneIndex?Math.min(pic.i,pictures.length-1):0;
  /** Trang luyện đọc to sau cảnh cuối: không phải cảnh nên không lưu làm vị trí đọc; nhớ theo phiên để mở truyện khác thì về trang truyện. */
  // Bố mẹ tắt giọng nói thì không có trang luyện đọc: trang cuối của truyện hiện luôn nút "Bé đã đọc xong".
  const practice=voiceOn?(c?.readAloudPractice??null):null;
  const [practiceSession,setPracticeSession]=useState<number|null>(null);
  const onPractice=!!practice&&practiceSession===c?.sessionId;
  const conversationEnabled=c?.storytellingConversationEnabled===true;
  const storytellingBlocked=storytellingReaderBlocked({conversationEnabled,narrationDisabled:narrDisabled,checkpointOpen:!!ask,onPractice,readingAloud:aloudState!=='idle',leaving});
  const storytellingVoiceAllowed=voiceOn&&!storytellingBlocked;
  const storytellingPackageRevision=c?.storytellingPackageRevision;
  // EP-07: phụ huynh chọn micro cho lượt trả lời lời mời và/hoặc lượt bé tự hỏi.
  const windowVoice=storytellingVoiceModeAllows(c?.storytellingVoiceInputMode,'STORYTELLER');
  const pushVoice=storytellingVoiceModeAllows(c?.storytellingVoiceInputMode,'CHILD');
  const storytelling=useStorytellingTurn({blocked:storytellingBlocked,voiceAllowed:storytellingVoiceAllowed&&(windowVoice||pushVoice),
    // Micro tự mở sau lời mời khi phụ huynh đã bật giọng nói; chế độ Chỉ nghe (kể cả trước giờ ngủ) thì không tự mở (ST-TC-30).
    autoVoiceWindow:storytellingVoiceAllowed&&windowVoice&&!r.listenOnly,
    onReplayPages:pages=>{replayedAt.current=performance.now();replayPagesRef.current(pages);},onTaleClosed:r.closeTale});
  const turnVoiceAllowed=storytellingVoiceAllowed&&(storytelling.initiator==='CHILD'?pushVoice:windowVoice);
  // Hands-free (thử nghiệm): phụ huynh chọn Rảnh tay; micro tự mở khi bé ở trang truyện, không khi Chỉ nghe/trước giờ ngủ.
  const handsFreeMode=c?.storytellingVoiceInputMode==='HandsFree'&&storytellingVoiceAllowed&&!r.listenOnly;
  // Lời mời đang chờ bé trả lời: máy chủ cho biết bé được chọn những câu trả lời nào và có được bỏ qua không.
  const activeCue=storytelling.cueId&&storytelling.cueId===scene?.storytellingCue?.cueId?scene.storytellingCue:null;
  const atEnd=!!scene&&index===scenes.length-1&&active>=pictures.length-1;
  const pageCount=totalPages+(practice?1:0);
  const currentPage=onPractice?pageCount:priorPics+active+1;
  /** Đoạn chữ của tranh đang hiện; cảnh chỉ 1 tranh thì cả cảnh. */
  const part=scene?(pictures.length>1?pictureParts(pictures,scene.text)[active]:{start:0,end:scene.text.length}):null;
  const starts=scene?segmentStarts(scene):[];
  const vocab=scene&&c?vocabRanges(scene.text,c.vocabulary):[];
  const currentSegment=scene?segmentForPart(scene,pictures.length>1?part:null,narratorPart):null;
  // segmentStarts trả theo thứ tự segmentOrder, nên tìm vị trí trong danh sách đã sắp xếp.
  const currentSegmentIndex=scene&&currentSegment?(scene.segments??[]).slice().sort((a,b)=>a.segmentOrder-b.segmentOrder).findIndex(s=>s.segmentId===currentSegment.segmentId):0;
  const handsFreeOn=handsFreeOffSession!==c?.sessionId;
  const handsFree=handsFreeMode&&handsFreeOn;
  const waitingForChild=storytelling.phase==='listening'&&storytelling.initiator==='CHILD'&&storytelling.recorder.state!=='recording';
  // Gọi "Tale ơi": truyện vẫn kể trong lúc hỏi máy chủ, chỉ dừng khi đúng là gọi người kể.
  const wakeCalls=useWakeCalls({
    active:handsFree,
    check:async(audio,signal)=>{const res=await r.storytellingWakeCheck(audio,justReplayed(replayedAt.current,performance.now()),signal);if(!res.success&&isOffline(res.status))throw new Error(res.message);if(isTaleClosed(res))r.closeTale();return res.success?res.data:null;},
    onUnsure:()=>{void storytelling.begin(LISTENING_CLIP,{initiator:'CHILD',promptText:LISTENING_CLIP.text,timeoutMs:MAYBE_WINDOW_MS});},
    onCalled:(audio,result,{followed,speaking})=>{
      const clips=clipsOfCall(audio,result,followed);
      if(speaking){
        // Bé đang nói dở yêu cầu: dừng truyện, không chen lời, đợi bé nói xong rồi gửi một lần.
        calledClips.current=clips;
        void storytelling.begin(undefined,{initiator:'CHILD'}).then(opened=>{if(!opened)calledClips.current=null;});
      }else if(clips.length){
        void storytelling.begin(undefined,{initiator:'CHILD',promptText:HEARD_CLIP.text}).then(opened=>{if(opened)sendVoiceTurnRef.current(joinClips(clips),true,HEARD_CLIP);});
      }else{
        const prompt=result.promptAudioUrl?{url:result.promptAudioUrl,text:result.promptText??LISTENING_CLIP.text}:LISTENING_CLIP;
        void storytelling.begin(prompt,{initiator:'CHILD',promptText:prompt.text});
      }
    },
  });
  // Câu hỏi "đoạn này…" nói về trang bé đang nghe lúc bắt đầu nói, không phải trang lúc máy chủ nhận ra tiếng gọi.
  const placeNow=()=>scene&&currentSegment?{
    currentPage,sceneId:scene.sceneId,segmentId:currentSegment.segmentId,
    playbackTimeMs:storytelling.controlsRef.current?.getCurrentTimeMs?.()??0,
    heardTextRatio:storytelling.controlsRef.current?.getHeardTextRatio?.(currentSegment.segmentId)??null,
  }:undefined;
  const [askedPlaces]=useState(()=>createAskedPlaces<NonNullable<ReturnType<typeof placeNow>>>());
  /** Gọi Tale xong bé ngừng một nhịp rồi mới nói yêu cầu: ghép thành một câu, vị trí tính từ lúc bé bắt đầu nói. */
  const joinClips=(clips:Blob[])=>{
    if(clips.length===1)return clips[0];
    const joined=joinMonoWavs(clips);
    askedPlaces.joined(joined,clips[0]);
    return joined;
  };
  // Lượt nghe đã khép (bé im, hoặc đã gửi) thì phần đang giữ không được dính sang lượt sau.
  useEffect(()=>{if(storytelling.phase!=='listening')calledClips.current=null;},[storytelling.phase]);
  const bargeIn=useBargeIn({
    // Micro mở suốt phiên, kể cả khi truyện chưa phát; không nghe lúc người kể đang mời hoặc đáp (không bắt nhầm lời người kể).
    enabled:handsFree,
    armed:waitingForChild||(storytelling.phase==='narrating'&&!!currentSegment?.audioUrl),
    narrating:narrPlaying,
    waitingForChild,
    onSpeech:()=>{wakeCalls.speaking(true);if(waitingForChild)storytelling.keepListening();askedPlaces.speechStarted(placeNow());},
    onUtterance:audio=>{
      wakeCalls.speaking(false);
      askedPlaces.recorded(audio);
      const held=calledClips.current;
      calledClips.current=null;
      if(held)sendVoiceTurnRef.current(joinClips([...held,audio]),true,HEARD_CLIP);
      else if(waitingForChild)sendVoiceTurnRef.current(audio,true);
      else if(storytelling.phase==='narrating')wakeCalls.submit(audio);
    },
  });
  // Bố mẹ đã cho gọi rảnh tay thì Tale luôn hiện, kể cả lúc không nghe được, để bé biết vì sao gọi mà Tale chưa đáp.
  const showTale=c?.storytellingVoiceInputMode==='HandsFree'&&voiceOn&&conversationEnabled&&!onPractice&&!r.done;
  const tale=taleStatus({
    ...bargeIn,checking:wakeCalls.checking,missed:wakeCalls.missed,problem:r.offline?'offline':wakeCalls.problem,on:handsFreeOn,
    listenOnly:r.listenOnly,bedtime:c?.storytellingBedtimeMode===true,blocked:storytellingBlocked&&!r.offline,
    hasNarration:!!currentSegment?.audioUrl,phase:storytelling.phase,
  },c?.storytellingWakePhrase);

  // Phụ đề chỉ dùng được khi truyện có mốc thời gian từng chữ; không có thì nút mờ và không tự bật.
  const storyTimed=scenes.some(s=>s.segments?.some(seg=>!!seg.wordTimingsJson?.trim()));
  // Derived: effective caption mode
  const captionMode=storyTimed&&captionOn&&canCaption&&!!scene&&!onPractice&&aloudState==='idle'&&!aloudResult&&!r.done;

  // Viewport detection + localStorage preference
  useEffect(()=>{
    const check=()=>{
      setCanCaption(window.innerWidth>window.innerHeight&&window.innerWidth>=720);
    };
    check();
    window.addEventListener('resize',check);
    // Load saved preference
    try{
      const saved=localStorage.getItem('kid-caption-mode');
      if(saved==='on')setCaptionOn(true);
      else if(saved==='off')setCaptionOn(false);
      else{
        const auto=window.matchMedia('(pointer: coarse) and (orientation: landscape)').matches&&window.innerWidth>=720;
        setCaptionOn(auto);
      }
    }catch{/*ignore*/}
    return ()=>window.removeEventListener('resize',check);
  },[]);

  const setCaption=(v:boolean)=>{
    setCaptionOn(v);
    try{localStorage.setItem('kid-caption-mode',v?'on':'off');}catch{/*ignore*/}
  };
  // Ẩn/hiện dòng phụ đề ở chế độ tranh to (bé chỉ xem tranh và nghe); nhớ lựa chọn trên máy.
  const [subOn,setSubOn]=useState(true);
  useEffect(()=>{try{if(localStorage.getItem('kid-caption-text')==='off')setSubOn(false);}catch{/*ignore*/}},[]);
  const toggleSub=()=>{const v=!subOn;setSubOn(v);try{localStorage.setItem('kid-caption-text',v?'on':'off');}catch{/*ignore*/}};

  // Esc to exit caption mode
  useEffect(()=>{
    if(!captionMode)return;
    const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')setCaption(false);};
    window.addEventListener('keydown',onKey);
    return ()=>window.removeEventListener('keydown',onKey);
  },[captionMode]);

  // Auto-hide chrome when playing in caption mode
  const wake=()=>{setChromeIdle(false);setWakeAt(Date.now());};
  useEffect(()=>{
    if(captionMode&&narrPlaying&&storytelling.phase==='narrating'){
      const t=setTimeout(()=>setChromeIdle(true),3000);
      return ()=>clearTimeout(t);
    }else{
      setChromeIdle(false);
    }
  },[captionMode,narrPlaying,storytelling.phase,wakeAt]);

  useEffect(()=>{
    if(!captionMode)return;
    window.addEventListener('keydown',wake);
    window.addEventListener('pointermove',wake);
    window.addEventListener('pointerdown',wake);
    return ()=>{
      window.removeEventListener('keydown',wake);
      window.removeEventListener('pointermove',wake);
      window.removeEventListener('pointerdown',wake);
    };
  },[captionMode]);

  // Reset narr state on scene change
  useEffect(()=>{
    setNarrPlaying(false);
    setNarrAt(null);
  },[scene?.sceneIndex]);

  useEffect(()=>{
    // EP-07: tốc độ (đã tính trước giờ ngủ) bé chọn lần trước.
    setNarrationRate(c?.storytellingPlaybackRate??1);
    proactiveCuesRef.current=new Set();
    replayQueue.current=[];
    submittedTurnBlobRef.current=null;
  },[c?.sessionId,c?.storytellingPlaybackRate]);

  useEffect(()=>{
    if(rec.state==='denied'){
      showToast('Bé cần cho phép dùng micro để đọc nhé.','warn');
      setAloudState('idle');
      pendingSend.current=false;
    }else if(rec.state==='unsupported'){
      showToast('Máy này chưa hỗ trợ ghi âm.','warn');
      setAloudState('idle');
      pendingSend.current=false;
    }
  },[rec.state]);

  // Thông báo của trang đọc hiện bằng toast; chỉ "hoàn thành truyện" (đi kèm done) là tin vui, còn lại là lỗi.
  useEffect(()=>{if(r.note)showToast(r.note,r.done?'ok':'err');},[r.note,r.done]);

  useEffect(()=>{
    if(aloudState==='recording'&&(rec.state==='converting'||rec.state==='ready')){
      setAloudState('busy');
      pendingSend.current=true;
    }
  },[aloudState,rec.state]);

  const readAloudRef=useRef(r.readAloud);
  const token=r.token;
  useEffect(()=>{readAloudRef.current=r.readAloud;});

  useEffect(()=>{
    if(!pendingSend.current||rec.state!=='ready'||!rec.blob)return;
    pendingSend.current=false;
    const blob=rec.blob;
    const segId=currentSegment?.segmentId;
    if(!segId||!token||!c?.sessionId){
      setAloudState('idle');
      return;
    }
    let mounted=true;
    void (async()=>{
      try{
        const res=await readAloudRef.current(segId,blob);
        if(!mounted)return;
        if(res.success&&res.data){
          setAloudResult(res.data);
          showToast(res.data.message||'Bé đọc hay quá!','ok');
        }else{
          if(res.status===403){
            showToast(res.message||'Bố mẹ chưa bật đọc bằng giọng nói cho bé.','err');
          }else{
            showToast(res.message||'Bé thử đọc lại nhé.','err');
          }
        }
      }catch(err){
        if(!mounted)return;
        const msg=err instanceof Error?err.message:'';
        showToast(msg||'Bé thử đọc lại nhé.','err');
      }finally{
        if(mounted)setAloudState('idle');
      }
    })();
    return ()=>{mounted=false;};
  },[rec.state,rec.blob,currentSegment?.segmentId,token,c?.sessionId]);

  useEffect(()=>{
    setAloudResult(null);
    recReset();
    pendingSend.current=false;
    setAloudState('idle');
  },[recReset,scene?.sceneIndex,active,currentSegment?.segmentId]);

  useEffect(()=>{
    if(captionRef.current)captionRef.current.scrollTop=0;
  },[scene?.sceneIndex,active]);

  const storytellingInteractRef=useRef(r.storytellingInteract);
  const storytellingVoiceRef=useRef(r.storytellingInteractVoice);
  const sendVoiceTurnRef=useRef<(blob:Blob,calledByName?:boolean,acknowledgement?:Clip)=>void>(()=>{});
  const storytellingRespondRef=useRef(storytelling.respond);
  const storytellingPreferencesRef=useRef(r.storytellingPreferences);
  useEffect(()=>{
    storytellingPreferencesRef.current=r.storytellingPreferences;
    storytellingInteractRef.current=r.storytellingInteract;
    storytellingVoiceRef.current=r.storytellingInteractVoice;
    storytellingRespondRef.current=storytelling.respond;
  });

  /** Lưu lựa chọn của bé cho lần sau; lỗi lưu không chặn nghe truyện. */
  const rememberPreference=useCallback((body:{playbackRate?:number;conversationMuted?:boolean})=>{
    void storytellingPreferencesRef.current(body).catch(()=>null);
  },[]);
  // Màn đọc không còn nút tắt hội thoại: xoá lựa chọn tắt đã lưu từ trước để trang phụ huynh không báo sai.
  useEffect(()=>{
    if(c?.storytellingConversationMuted)rememberPreference({conversationMuted:false});
  },[c?.sessionId,c?.storytellingConversationMuted,rememberPreference]);
  const changeNarrationRate=useCallback((rate:number)=>{
    setNarrationRate(rate);
    rememberPreference({playbackRate:rate});
  },[rememberPreference]);

  const handleStorytellingIntent=(intent:StorytellingIntent)=>{
    if(!scene||!currentSegment||storytellingBlocked)return;
    const clientEventId=typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function'?crypto.randomUUID():`evt-${Date.now()}`;
    const turnId=storytelling.turnId??clientEventId;
    const initiator=storytelling.initiator??'CHILD';
    const cueId=storytelling.cueId;
    const playbackTimeMs=storytelling.controlsRef.current?.getCurrentTimeMs?.()??0;
    const heardTextRatio=storytelling.controlsRef.current?.getHeardTextRatio?.(currentSegment.segmentId)??null;
    // Hỏi nghĩa từ: ưu tiên từ khó vừa được kể gần nhất trong cảnh, chưa kể tới từ nào thì lấy từ đầu tiên.
    const heardEnd=(starts[currentSegmentIndex]??0)+(heardTextRatio??0)*currentSegment.text.length;
    const askedVocab=vocab.filter(v=>v.end<=heardEnd).at(-1)??vocab[0];
    const targetText=intent==='WORD_MEANING'&&askedVocab?c?.vocabulary.find(v=>v.id===askedVocab.id)?.term:undefined;
    void storytelling.respond(async signal=>{
      const res=await storytellingInteractRef.current({
        clientEventId,
        turnId,
        initiator,
        cueId,
        packageRevision:storytellingPackageRevision,
        intent,
        targetText,
        sceneId:scene.sceneId,
        segmentId:currentSegment.segmentId,
        playbackTimeMs,
        heardTextRatio,
        currentPlaybackRate:narrationRate,
      },signal);
      return res.success?toStorytellingTurnResponse(res.data,changeNarrationRate):failedTurnResponse(res.status,res.errors);
    });
  };

  const sendVoiceTurn=(blob:Blob,calledByName=false,acknowledgement?:Clip)=>{
    const place=askedPlaces.of(blob)??placeNow();
    if(!place||submittedTurnBlobRef.current===blob)return;
    submittedTurnBlobRef.current=blob;
    const clientEventId=typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function'?crypto.randomUUID():`evt-${Date.now()}`;
    const turnId=storytelling.turnId??clientEventId;
    const initiator=storytelling.initiator??'CHILD';
    const cueId=storytelling.cueId;
    void storytellingRespondRef.current(async signal=>{
      const res=await storytellingVoiceRef.current({
        audio:blob,
        calledByName,
        pagesPerScene:scenePicsList.map(list=>list.length),
        ...place,
        clientEventId,
        turnId,
        initiator,
        cueId,
        packageRevision:storytellingPackageRevision,
        currentPlaybackRate:narrationRate,
      },signal);
      return res.success?toStorytellingTurnResponse(res.data,changeNarrationRate):failedTurnResponse(res.status,res.errors);
    },acknowledgement);
  };
  useEffect(()=>{sendVoiceTurnRef.current=sendVoiceTurn;});
  useEffect(()=>{
    if(storytelling.phase!=='listening'||storytelling.recorder.state!=='ready'||!storytelling.recorder.blob)return;
    sendVoiceTurnRef.current(storytelling.recorder.blob);
  },[storytelling.phase,storytelling.recorder.state,storytelling.recorder.blob]);

  const handleMic=()=>{
    if(aloudState==='busy'||disabled||storytelling.phase!=='narrating')return;
    if(aloudState==='recording'){
      setAloudState('busy');
      pendingSend.current=true;
      rec.stop();
      return;
    }
    if(typeof window==='undefined'||!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){
      showToast('Máy này chưa hỗ trợ ghi âm.','warn');
      return;
    }
    setAloudResult(null);
    setAloudState('recording');
    void rec.start();
  };

  const handleRetry=()=>{
    setAloudResult(null);
    rec.reset();
    setAloudState('idle');
  };

  /** Chỉ hỏi tương tác khi bé nghe hết cảnh hoặc đi tiếp qua cảnh đó. */
  // resume: không có tương tác thì true; có tương tác thì true khi bé bấm "Đọc tiếp" hoặc "Để sau", đóng hộp (Esc) là false.
  // shown: có hiện tương tác không; bé vừa xong hoặc bỏ qua tương tác thì giọng kể đọc tiếp dù lúc bấm sang trang giọng đang dừng.
  const guarded=(then:(resume:boolean,shown:boolean)=>void)=>{if(scene&&r.pending(scene))setAsk({scene,then});else then(true,false);};

  /** Sang cảnh khác; giọng kể đang đọc (hoặc đọc dở trước khi tương tác) thì cảnh mới đọc tiếp luôn. */
  const goScene=(target:ReadingScene,picture:number,play:boolean)=>{
    if(storytelling.phase!=='narrating')storytelling.finish('stop');
    // Giọng kể của cảnh cũ bị gỡ khi đổi cảnh, không kịp báo đã dừng; cảnh mới phát thì tự báo lại.
    narrating.current=false;
    // Lật qua lại cảnh đã làm tương tác thì không hỏi lại; chỉ khi bé bấm nghe lại (onListen) mới mở vòng làm mới.
    setAutoScene(play?target.sceneIndex:null);
    setPic({scene:target.sceneIndex,i:picture});
    void r.save(target.sceneIndex+1);
  };

  /** Giọng kể có đi tiếp sang cảnh mới không: đang kể, hoặc bé "Nghe là chính" lật trang khi giọng chưa kịp phát. Bé đã bấm dừng thì thôi. */
  const keepsNarrating=()=>narrating.current||(r.autoNarrate&&!!scene&&autoScene===scene.sceneIndex);

  /** "Nghe lại đoạn 1 đoạn 2": mở trang đầu tiên bé xin và kể; kể xong thì sang trang kế trong danh sách. */
  const replayPages=(pages:number[])=>{
    const [page,...rest]=pages;
    const target=pageAt(scenes,page);
    if(narrDisabled||!target)return;
    replayQueue.current=rest;
    setNarrPlaying(false);
    setReplayRun(run=>run+1);
    goScene(target.scene,target.picture,true);
  };
  useEffect(()=>{replayPagesRef.current=replayPages;});

  const nextPage=()=>{
    if(disabled||!scene)return;
    replayQueue.current=[];
    if(active<pictures.length-1){
      if(storytelling.phase!=='narrating')storytelling.finish('stop');
      fadePage(()=>setPic({scene:scene.sceneIndex,i:active+1}));
      return;
    }
    if(index<scenes.length-1){
      const nextScene=scenes[index+1];
      const play=keepsNarrating();
      guarded((resume,shown)=>fadePage(()=>goScene(nextScene,0,(play||shown)&&resume)));
    }else if(practice&&c)guarded(()=>setPracticeSession(c.sessionId));
  };

  const prevPage=()=>{
    if(disabled||!scene)return;
    replayQueue.current=[];
    if(active>0){
      if(storytelling.phase!=='narrating')storytelling.finish('stop');
      fadePage(()=>setPic({scene:scene.sceneIndex,i:active-1}));
      return;
    }
    if(index>0){
      const prevScene=scenes[index-1];
      const prevPics=scenePictures(prevScene);
      const play=keepsNarrating();
      fadePage(()=>goScene(prevScene,Math.max(0,prevPics.length-1),play));
    }
  };

  /** Ở trang cuối: quay về tranh đầu của cảnh đầu (đang nghe thì đọc lại từ đầu luôn). */
  const restart=()=>{
    if(disabled||!scenes.length||!scene)return;
    replayQueue.current=[];
    // Truyện chỉ có một cảnh: lật về tranh đầu trong cùng cảnh, giọng kể tự theo về đầu trang.
    if(scenes[0].sceneIndex===scene.sceneIndex){
      if(storytelling.phase!=='narrating')storytelling.finish('stop');
      fadePage(()=>setPic({scene:scene.sceneIndex,i:0}));
      return;
    }
    const play=keepsNarrating();
    fadePage(()=>goScene(scenes[0],0,play));
  };

  /** Giọng kể đọc hết chữ của tranh đang hiện: tự lật sang tranh kế để đọc tiếp. */
  const partEnded=()=>{
    if(narrDisabled||!scene||active>=pictures.length-1)return;
    if(replayQueue.current.length){replayPages(replayQueue.current);return;}
    fadePage(()=>setPic({scene:scene.sceneIndex,i:active+1}));
  };

  /**
   * Giọng kể đọc hết cảnh: không có tương tác thì sang cảnh sau và đọc tiếp.
   * Có tương tác thì dừng hỏi bé; bé bấm "Đọc tiếp" hoặc "Để sau" thì sang cảnh sau và phát tiếp, đóng hộp thì không tự phát.
   */
  const sceneEnded=()=>{
    if(!scene||ask||aloudState!=='idle'||narrDisabled)return;
    const nextScene=index<scenes.length-1?scenes[index+1]:null;
    guarded(resume=>{
      if(resume&&replayQueue.current.length){replayPages(replayQueue.current);return;}
      replayQueue.current=[];
      if(nextScene)goScene(nextScene,0,resume);
    });
  };

  const storytellingBar=<KidStorytellingBar phase={storytelling.phase} initiator={storytelling.initiator} promptText={storytelling.promptText} responseText={storytelling.responseText} heardText={storytelling.heardText} responseAudioFailed={storytelling.responseAudioFailed} voiceOn={turnVoiceAllowed} acceptedIntents={activeCue?.acceptedIntents} skippable={activeCue?.skippable} recorderState={storytelling.recorder.state} recorderSeconds={storytelling.recorder.seconds} handsFreeListening={bargeIn.listening&&waitingForChild} hasVocabulary={vocab.length>0} playbackRate={narrationRate} onSelectIntent={handleStorytellingIntent} onStartVoice={storytelling.startVoiceCapture} onStopVoice={storytelling.recorder.stop} onResume={()=>storytelling.finish('resume')} onDismissResponse={storytelling.clearResponseText}/>;
  /** Chạm vào Tale: đang trò chuyện thì thôi trò chuyện, truyện kể tiếp và Tale ngủ; còn lại thì tắt hoặc bật micro. */
  const toggleTale=()=>{
    const talking=storytelling.phase!=='narrating';
    if(talking){storytelling.finish('resume');storytelling.clearResponseText();}
    setHandsFreeOffSession(talking||handsFreeOn?c?.sessionId??null:null);
  };
  const storyNav=<nav className="kid-story-navigation" aria-label="Tiến độ truyện"><button type="button" className="kid-side-nav is-prev kid-btn3d is-sky" aria-label="Trang trước" title="Trang trước" disabled={disabled||(index<=0&&active<=0)} onClick={prevPage}><ChevronLeft aria-hidden="true"/></button><span className="kid-scene-count">{captionMode?<span className="sr-only">Trang </span>:'Trang '}{currentPage}/{pageCount}</span><button type="button" className="kid-side-nav is-next kid-btn3d is-sky" aria-label="Trang sau" title="Trang sau" disabled={disabled||(atEnd&&!practice)} onClick={nextPage}><ChevronRight aria-hidden="true"/></button>{/* Xem cả trang chỉ giữ tranh và phụ đề: ẩn Yêu thích, Đọc cả đoạn (đang ghi âm thì captionMode đã tự tắt). */}{!captionMode&&<span className="kid-bar-actions"><button className="kid-btn3d is-sky" disabled={disabled} aria-pressed={!!r.session?.isFavorited} onClick={()=>void r.flag('favorite')}><Heart aria-hidden="true"/>Yêu thích</button></span>}{conversationEnabled&&!captionMode&&!r.done&&<button type="button" className="kid-btn3d is-sky" disabled={disabled||storytellingBlocked||storytelling.phase!=='narrating'||!currentSegment?.audioUrl} onClick={()=>void storytelling.begin(undefined,{initiator:'CHILD',promptText:'Em muốn nhờ người kể làm gì nào?'})}><MessageCircle aria-hidden="true"/>Hỏi người kể</button>}{!captionMode&&<button type="button" className={`kid-btn3d is-sky kid-read-aloud-btn${aloudState==='recording'?' kid-read-aloud-btn--recording':aloudState==='busy'?' kid-read-aloud-btn--busy':''}`} disabled={!currentSegment||currentSegment.segmentId==null||aloudState==='busy'||disabled} onClick={handleMic} aria-label={aloudState==='recording'?'Dừng đọc':aloudState==='busy'?'Đang chấm điểm':'Đọc cả đoạn'} title={!currentSegment||currentSegment.segmentId==null?'Chưa luyện đọc được đoạn này':aloudState==='recording'?'Dừng đọc':aloudState==='busy'?'Đang chấm điểm':'Bé đọc to cả đoạn này'}><Mic aria-hidden="true"/>{aloudState==='recording'?'Dừng':aloudState==='busy'?'Đang chấm':'Đọc cả đoạn'}</button>}{aloudResult&&<button type="button" className="kid-btn3d is-sky kid-btn-icon kid-read-aloud-retry" aria-label="Đọc lại" title="Đọc lại" disabled={aloudState==='busy'||disabled} onClick={handleRetry}><RotateCcw aria-hidden="true"/></button>}{atEnd&&!r.done&&totalPages>1&&<button type="button" className="kid-btn3d is-sky" disabled={disabled} onClick={restart} title="Đọc lại từ trang đầu"><RotateCcw aria-hidden="true"/>Đọc lại từ đầu</button>}{atEnd&&!practice&&!r.done&&<button className="kid-btn3d is-gold" disabled={disabled} onClick={()=>guarded(()=>void r.complete())}><Check aria-hidden="true"/>Bé đã đọc xong</button>}</nav>;
  if(!c)return null;
  return <article className={`kid-theater${captionMode?' is-caption':''}${captionMode&&chromeIdle?' kid-caption-idle':''}`} aria-label="Sân khấu kể chuyện">
    <KidTimeBanner status={r.timeStatus}/>
    {onBreak&&r.timeStatus&&<KidRestOverlay status={r.timeStatus} onDone={r.recheckTime} onExit={onExit}/>}
    {/* Không còn công tắc Tự đọc / Nghe đọc: theo cài đặt trong hồ sơ của bé, và tự ghi "Nghe là chính" khi bé bấm loa (onListen của KidNarrator). */}
    <header className="kid-theater-top"><button className="kid-btn3d is-sky" disabled={r.busy} onClick={()=>{setLeaving(true);void r.leave().finally(()=>setLeaving(false));}}><ArrowLeft aria-hidden="true"/>Về danh sách đọc</button>{canCaption&&!r.done&&(storyTimed
            ?<button type="button" className="kid-btn3d is-sky" title={captionMode?'Về trang đọc thường':'Xem tranh cả trang'} onClick={()=>setCaption(!captionMode)}>{captionMode?<><Minimize aria-hidden="true"/>Thu nhỏ</>:<><Maximize aria-hidden="true"/>Cả trang</>}</button>
            :<button type="button" className="kid-btn3d is-sky is-disabled" aria-disabled="true" title="Truyện này chưa có chữ chạy theo giọng đọc" onClick={()=>showToast('Truyện này chưa có chữ chạy theo giọng đọc nên chưa xem cả trang được.','info')}><Maximize aria-hidden="true"/>Cả trang</button>)}{captionMode&&<button type="button" className="kid-btn3d is-sky kid-btn-icon" aria-pressed={subOn} aria-label={subOn?'Ẩn phụ đề':'Hiện phụ đề'} title={subOn?'Ẩn phụ đề':'Hiện phụ đề'} onClick={toggleSub}>{subOn?<Captions aria-hidden="true"/>:<CaptionsOff aria-hidden="true"/>}</button>}{conversationEnabled&&captionMode&&!onPractice&&!r.done&&<button type="button" className="kid-btn3d is-sky" disabled={disabled||storytellingBlocked||storytelling.phase!=='narrating'||!currentSegment?.audioUrl} onClick={()=>void storytelling.begin(undefined,{initiator:'CHILD',promptText:'Em muốn nhờ người kể làm gì nào?'})}><MessageCircle aria-hidden="true"/>Hỏi người kể</button>}{!c?.storytellingBedtimeMode&&<button type="button" className="kid-btn3d is-sky" aria-pressed={r.listenOnly} title="Chỉ nghe truyện, không dừng lại để chơi" disabled={disabled} onClick={()=>void r.flag('listenOnly')}><Headphones aria-hidden="true"/>Chỉ nghe</button>}</header>
    {!scene&&<section className="kid-reader-empty" role="status"><Frog mood="think" size={96}/><h2 className="display">Truyện này chưa có nội dung để đọc</h2><p>Em chọn truyện khác nhé!</p></section>}
    {scene&&onPractice&&practice&&<KidReadAloudPractice key={c.sessionId} practice={practice} disabled={disabled} onRecord={r.readAloudPractice}>
      <nav className="kid-story-navigation" aria-label="Tiến độ truyện"><button type="button" className="kid-side-nav kid-btn3d is-sky" aria-label="Trang trước" title="Trang trước" disabled={disabled} onClick={()=>setPracticeSession(null)}><ChevronLeft aria-hidden="true"/></button><span className="kid-scene-count">Trang {currentPage}/{pageCount}</span><button type="button" className="kid-side-nav kid-btn3d is-sky" aria-label="Trang sau" title="Trang sau" disabled><ChevronRight aria-hidden="true"/></button>{!r.done&&<button className="kid-btn3d is-gold" disabled={disabled} onClick={()=>void r.complete()}><Check aria-hidden="true"/>Bé đã đọc xong</button>}</nav>
    </KidReadAloudPractice>}
    {scene&&!onPractice&&<div className="kid-reader" key={scene.sceneIndex}>
      <div className="kid-reader-main">
      {showTale&&<KidTale status={tale} on={handsFreeOn} canToggle={handsFreeMode&&!disabled} onToggle={toggleTale} levelRef={bargeIn.levelRef}>{storytellingBar}</KidTale>}
      <div className="kid-reader-visual">
          <ScenePictures pictures={pictures} active={active} alt={`Tranh cảnh ${index+1}`}>
          {!r.done&&<KidNarrator key={`${c.sessionId}:${scene.sceneIndex}:${replayRun}`} scene={scene} disabled={narrDisabled} paused={!!ask||aloudState==='recording'||aloudState==='busy'} controlsRef={storytelling.controlsRef} playbackRate={narrationRate} onListen={async()=>{await r.replay(scene);return r.mode==='ListenFirst'?true:r.save(r.page,'ListenFirst');}} onEvent={r.event} range={part?{start:part.start,end:part.end}:{start:0,end:scene.text.length}} onSceneEnd={sceneEnded} onSegmentChange={setNarratorPart} autoStart={autoScene===scene.sceneIndex} onPartEnd={partEnded} onPlayingChange={p=>{narrating.current=p;setNarrPlaying(p);if(p)setAutoScene(null);}} onTextProgress={setNarrAt} onProgress={p=>{
            const cue=scene.storytellingCue;
            const cueKey=proactiveCueToOffer({cue,sessionId:c.sessionId,segmentId:currentSegment?.segmentId,progress:p,
              blocked:storytellingBlocked,listenOnly:r.listenOnly,narrating:storytelling.phase==='narrating',
              hasInteraction:!!scene.interaction,offered:proactiveCuesRef.current});
            if(!cue||!cueKey) return;
            proactiveCuesRef.current.add(cueKey);
            void storytelling.begin({url:cue.promptAudioUrl,text:cue.promptText},{
              initiator:'STORYTELLER',cueId:cue.cueId,promptText:cue.promptText,timeoutMs:cue.timeoutMs,
            });
          }} onWord={setReadingWord} onNoHighlight={()=>{if(noHighlightTold.current===c.sessionId)return;noHighlightTold.current=c.sessionId;showToast('Truyện này chưa có tô sáng chữ khi nghe đọc.','info');}}/>}
        </ScenePictures>
      </div>
      {/* Xem cả trang: thanh trang nằm dưới phụ đề, trong .kid-reader-side. */}
      {!captionMode&&storyNav}
      </div>
      <div className="kid-reader-side">
        <div className="kid-story-caption" ref={captionRef}>
          {captionMode
            ?subOn&&<KidCaptionStage key={part?.start??0} text={scene.text} part={part??{start:0,end:scene.text.length}} reading={readingWord} at={narrPlaying?narrAt:null} playing={narrPlaying} vocab={vocab} renderVocab={(id,text,key)=><KidVocabWord key={`v${key}`} id={id} definition={r.definition} busy={r.busy} disabled={r.blocked} initialAudioUrl={c?.vocabulary.find(v=>v.id===id)?.audioUrl??null} onEnsureAudio={r.ensureVocabularyAudio} onLookup={(v)=>void r.lookup(v)} onSave={()=>void r.collect()}>{text}</KidVocabWord>} onNextPage={nextPage}/>
            :<Caption text={scene.text} part={part} result={aloudResult} segment={currentSegment} segmentStart={starts[currentSegmentIndex>=0?currentSegmentIndex:0]??0} reading={readingWord} vocab={vocab} renderVocab={(id,text,key)=><KidVocabWord key={`v${key}`} id={id} definition={r.definition} busy={r.busy} disabled={r.blocked} initialAudioUrl={c?.vocabulary.find(v=>v.id===id)?.audioUrl??null} onEnsureAudio={r.ensureVocabularyAudio} onLookup={(v)=>void r.lookup(v)} onSave={()=>void r.collect()}>{text}</KidVocabWord>}/>}
        </div>
        {!showTale&&storytellingBar}
        {captionMode&&storyNav}
      </div>
    </div>}
    {ask&&!r.done&&<KidInteraction key={ask.scene.interaction!.id} interaction={ask.scene.interaction!} busy={r.busy}
      voiceOn={voiceOn} sceneImageUrl={scenePictures(ask.scene).at(-1)?.url??null}
      onPractice={(audio,lineId)=>r.readAloudPractice(ask.scene.interaction!.id,audio,lineId)}
      onSteps={body=>r.listeningSteps(ask.scene.interaction!.id,body)}
      onFreeAnswer={audio=>r.freeAnswer(ask.scene.interaction!.id,audio)}
      onSubmit={(body,onInvalid)=>r.attempt(ask.scene.interaction!.id,body,onInvalid)}
      onReplay={i=>{r.reask(ask.scene.interaction!.id);setAsk(null);void r.save(i+1);}}
      onContinue={resume=>{const next=ask.then;setAsk(null);next(resume,true);}}/>}
    {r.done&&<FinishPopup reader={r} onBack={onFinished??r.close}/>}
  </article>;
}
