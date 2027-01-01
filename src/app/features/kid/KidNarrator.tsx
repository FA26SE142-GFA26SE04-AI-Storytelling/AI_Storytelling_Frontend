'use client';
import {useEffect,useImperativeHandle,useMemo,useRef,useState,type Ref} from 'react';
import {Volume1,Volume2,VolumeX} from 'lucide-react';
import type {ReadingScene,ReadingEvent} from '@/app/types/childReading';
import {markKidActivity} from '@/app/lib/kidActivity';
import {charInSegment,parseWordTimings,secondsAtChar,segmentStarts,wordAt} from './scenePictures';
import {prefetchMedia,useAuthedMediaUrl} from '@/app/lib/useAuthedMediaUrl';

export type NarratorConversationHold = (action: 'resume' | 'replay' | 'pause' | 'stop') => Promise<boolean>;
export interface NarratorControls {
  holdForConversation: (onInterrupted?: () => void) => NarratorConversationHold | null;
  getCurrentTimeMs?: () => number;
  /** Phần chữ (0–1) bé đã nghe liền mạch từ đầu đoạn; null khi giọng kể đang ở đoạn khác. */
  getHeardTextRatio?: (segmentId: number) => number | null;
}

type ConversationHold = { source: string; part: number; onInterrupted?: () => void };

/**
 * autoStart: vào cảnh là tự đọc luôn (giọng kể đang đọc dở từ cảnh trước, hoặc bé vừa xong tương tác).
 * onPartEnd: đọc hết chữ của tranh đang hiện, báo để màn đọc tự lật sang tranh kế rồi đọc tiếp.
 * onPlayingChange: báo giọng kể đang phát hay đã dừng, để màn đọc biết có cần đọc tiếp sau tương tác không.
 * onWord: chữ đang được kể [start, end) trong chữ của cảnh, để tô sáng; null khi không phát hoặc đoạn không có mốc thời gian từng chữ.
 * onNoHighlight: đoạn vừa phát không có mốc thời gian từng chữ trong DB nên không tô sáng.
 * onProgress: vị trí ký tự đang kể trong chữ của cảnh (theo mốc từng chữ nếu có, không thì ước theo nhịp đọc), báo khi đang phát để chế độ phụ đề chọn khúc.
 */
type PlayedRange = { start: number; end: number };

/** Giây cuối cùng bé đã nghe liền mạch từ đầu đoạn; dừng ở khúc đầu tiên bị kéo thanh phát bỏ qua (> 0.25s). */
function heardUntil(ranges: readonly PlayedRange[]): number {
  const sorted = ranges
    .filter(r => Number.isFinite(r.start) && Number.isFinite(r.end) && r.end > r.start)
    .slice()
    .sort((a, b) => a.start - b.start);
  if (sorted.length === 0 || sorted[0].start > 0.15) return 0;
  let coveredEnd = sorted[0].end;
  for (const range of sorted) {
    if (range.start > coveredEnd + 0.25) break;
    if (range.end > coveredEnd) coveredEnd = range.end;
  }
  return coveredEnd;
}

/** Phần chữ (0–1) của đoạn đã được kể cho bé nghe liền mạch từ đầu, để hỏi đáp được ngay khi đoạn chưa hết. */
export function heardTextRatio(
  text: string, timings: ReturnType<typeof parseWordTimings>, ranges: readonly PlayedRange[], duration: number,
): number {
  if (!text) return 0;
  if (hasPlayedFullSegmentRanges(ranges, duration)) return 1;
  const heard = heardUntil(ranges);
  return heard > 0 ? charInSegment(text, timings, heard, duration) / text.length : 0;
}

/**
 * Kiểm tra bé đã nghe trọn đoạn (kể cả khi tạm dừng để hỏi người kể rồi nghe tiếp đúng vị trí),
 * nhưng kéo thanh phát bỏ qua bất kỳ khúc nào (> 0.25s) sẽ trả false.
 */
export function hasPlayedFullSegmentRanges(
  ranges: readonly PlayedRange[],
  duration: number,
): boolean {
  if (!Number.isFinite(duration) || duration <= 0) return false;
  const heard = heardUntil(ranges);
  return heard > 0 && heard >= duration - 0.15;
}

function playedRanges({played}: HTMLAudioElement): PlayedRange[] {
  return Array.from({length: played.length}, (_, i) => ({ start: played.start(i), end: played.end(i) }));
}

function playedFullSegment(audio: HTMLAudioElement) {
  return hasPlayedFullSegmentRanges(playedRanges(audio), audio.duration);
}

/** Đoạn chứa vị trí chữ `offset` và khoảng cách từ đầu đoạn tới đó. */
function openingAt(starts:number[],offset:number):{part:number;rel:number} {
  let part=0;
  starts.forEach((start,i)=>{if(start<=offset)part=i;});
  return {part,rel:Math.max(0,offset-(starts[part]??0))};
}

export default function KidNarrator({scene,disabled,onListen,onEvent,onSceneEnd,paused,onSegmentChange,range,autoStart,onPartEnd,onPlayingChange,onWord,onNoHighlight,onProgress,onTextProgress,controlsRef,playbackRate=1}:{scene:ReadingScene;disabled:boolean;onListen:()=>Promise<boolean>;onEvent:(type:ReadingEvent,payload?:string)=>Promise<void>;onSceneEnd?:()=>void;paused:boolean;onSegmentChange?:(part:number)=>void;range:{start:number;end:number};autoStart?:boolean;onPartEnd?:()=>void;onPlayingChange?:(playing:boolean)=>void;onWord?:(word:{start:number;end:number}|null)=>void;onNoHighlight?:()=>void;onProgress?:(ratio:number)=>void;onTextProgress?:(offset:number)=>void;controlsRef?:Ref<NarratorControls>;playbackRate?:number}) {
  const segments=scene.segments.slice().sort((a,b)=>a.segmentOrder-b.segmentOrder);
  const clampedRate=Math.min(1.2,Math.max(0.8,playbackRate));
  // Mở ra ở giữa cảnh (trang thứ hai trở đi của cảnh nhiều tranh) thì kể từ đầu trang đó, không từ đầu cảnh.
  const [opening]=useState(()=>openingAt(segmentStarts(scene),range.start));
  const [part,setPart]=useState(opening.part),[playing,setPlaying]=useState(false),[busy,setBusy]=useState(false);
  const [failed,setFailed]=useState(false);
  const audio=useRef<HTMLAudioElement>(null),auto=useRef(!!autoStart),generation=useRef(0),lock=useRef(false);
  const pauseGate=useRef(disabled||paused);
  const conversationHold=useRef<ConversationHold|null>(null);
  const [conversationPaused,setConversationPaused]=useState(false);
  const rangeRef=useRef(range);
  useEffect(()=>{rangeRef.current=range;});
  const held=useRef(false);
  const pendingSeek=useRef<number|null>(opening.rel>0?0:null),pendingRel=useRef(opening.rel);
  const current=segments[part];
  // Tải src audio qua hook (hỗ trợ URL proxy cần token; trả blob URL hoặc URL gốc)
  const media=useAuthedMediaUrl(current?.audioUrl);
  // Đang kể đoạn này thì tải sẵn đoạn sau của cảnh, để chuyển đoạn không bị khựng.
  const nextUrl=segments[part+1]?.audioUrl;
  const upcoming=useRef<ReturnType<typeof prefetchMedia>>(null);
  useEffect(()=>{if(playing)upcoming.current=prefetchMedia(nextUrl,'audio');},[playing,nextUrl]);

  useImperativeHandle(controlsRef,()=>({
    holdForConversation(onInterrupted) {
      const player=audio.current;
      if(!player||pauseGate.current||conversationHold.current||!media.src)return null;
      const token={source:media.src,part,onInterrupted};
      const run=generation.current;
      const source=player.getAttribute('src');
      const wasPlaying=!player.paused;
      conversationHold.current=token;
      auto.current=false;
      player.pause();
      const position=player.currentTime;
      setConversationPaused(true);

      return async action=>{
        if(conversationHold.current!==token)return false;
        conversationHold.current=null;
        setConversationPaused(false);
        if(action==='stop'||pauseGate.current||generation.current!==run||
          audio.current!==player||source!==player.getAttribute('src'))return false;
        if(action==='pause'){
          if(player.currentTime!==position)player.currentTime=position;
          return true;
        }
        const target=action==='replay'?0:position;
        if(player.currentTime!==target)player.currentTime=target;
        if(!wasPlaying&&action!=='replay')return false;
        return player.play().then(()=>true,()=>false);
      };
    },
    getCurrentTimeMs() {
      return Math.round((audio.current?.currentTime??0)*1000);
    },
    getHeardTextRatio(segmentId) {
      const player=audio.current;
      if(!player||!current||current.segmentId!==segmentId)return null;
      return heardTextRatio(current.text,parseWordTimings(current.wordTimingsJson??null),playedRanges(player),player.duration);
    },
  }),[media.src,part,current]);

  useEffect(()=>{
    const active=conversationHold.current;
    if(!active||(!disabled&&!paused&&active.source===media.src&&active.part===part))return;
    conversationHold.current=null;
    setConversationPaused(false);
    active.onInterrupted?.();
  },[disabled,paused,media.src,part]);
  // Kết hợp lỗi từ state nội bộ và lỗi tải media
  const broken=failed||media.failed;
  const starts=useMemo(()=>segmentStarts(scene),[scene]);
  const timings=useMemo(()=>parseWordTimings(current?.wordTimingsJson??null),[current?.wordTimingsJson]);
  const report=()=>{
    const a=audio.current;
    if(!a||!current)return;
    const r=rangeRef.current;
    const offset=(starts[part]??0)+charInSegment(current.text,timings,a.currentTime,a.duration);
    if(!a.paused&&offset>=r.end&&r.end<scene.text.length){
      a.pause();
      held.current=true;
      onPartEnd?.();
    }
  };
  // Tô sáng chữ đang kể: lúc phát thì đọc vị trí theo từng khung hình (mượt hơn timeupdate ~4 lần/giây),
  // chỉ báo lên khi sang chữ khác để màn đọc không vẽ lại liên tục.
  const live=useRef({current,timings,part,starts,text:scene.text,onWord,onProgress,onTextProgress});
  useEffect(()=>{live.current={current,timings,part,starts,text:scene.text,onWord,onProgress,onTextProgress};});
  const lastWord=useRef<number|null>(null);
  const emitWord=(w:{start:number;end:number}|null)=>{
    const key=w?w.start:null;
    if(key===lastWord.current)return;
    lastWord.current=key;
    live.current.onWord?.(w);
  };
  useEffect(()=>{
    if(!playing){emitWord(null);return;}
    let id=0;
    const loop=()=>{
      const a=audio.current,l=live.current;
      // Chỉ tô sáng theo mốc thời gian thật trong DB; không có thì không ước lượng.
      if(a&&l.current)emitWord(!l.timings.length?null:wordAt(l.text,(l.starts[l.part]??0)+charInSegment(l.current.text,l.timings,a.currentTime,a.duration)));
      if(a&&l.current&&a.duration>0){
        l.onTextProgress?.((l.starts[l.part]??0)+charInSegment(l.current.text,l.timings,a.currentTime,a.duration));
        l.onProgress?.(a.currentTime/a.duration);
      }
      id=requestAnimationFrame(loop);
    };
    id=requestAnimationFrame(loop);
    return()=>cancelAnimationFrame(id);
  },[playing]);
  useEffect(()=>()=>{const active=conversationHold.current;conversationHold.current=null;active?.onInterrupted?.();live.current.onWord?.(null);},[]);
  const prevRange=useRef({start:range.start,end:range.end});
  useEffect(()=>{
    const isAdvance=range.start>prevRange.current.start;
    const isBack=range.start<prevRange.current.start;
    const changed=range.start!==prevRange.current.start||range.end!==prevRange.current.end;
    if(isBack)held.current=false;
    prevRange.current={start:range.start,end:range.end};

    if(isAdvance&&held.current&&!disabled&&!paused&&!conversationHold.current){
      held.current=false;
      if(media.src&&audio.current){
        void audio.current.play().catch(()=>{});
      }else{
        auto.current=true;
      }
      return;
    }

    // Bé tự lật trang: đưa giọng kể về đầu trang mới; đang phát thì đọc tiếp từ đó.
    const isAudioPlaying=audio.current?!audio.current.paused:playing;
    if(changed&&!held.current){
      let targetIndex=0;
      for(let i=0;i<starts.length;i++){
        if(starts[i]<=range.start)targetIndex=i;
      }
      if(isAudioPlaying&&targetIndex!==part)auto.current=true;
      setPart(targetIndex);
      const segStart=starts[targetIndex]??0;
      if(segStart<range.start){
        const rel=range.start-segStart;
        const seg=segments[targetIndex];
        const segTimings=seg?parseWordTimings(seg.wordTimingsJson??null):timings;
        const dur=audio.current?.duration||0;
        const sec=secondsAtChar(seg?.text??scene.text,segTimings,rel,dur);
        if(targetIndex===part&&audio.current&&audio.current.readyState>=1&&dur>0){
          audio.current.currentTime=sec;
          pendingSeek.current=null;
          pendingRel.current=0;
        }else{
          pendingSeek.current=sec;
          pendingRel.current=rel;
        }
      }else{
        if(targetIndex===part&&audio.current&&audio.current.readyState>=1){
          audio.current.currentTime=0;
        }
        pendingSeek.current=0;
        pendingRel.current=0;
      }
    }
  },[range.start,range.end,disabled,paused,media.src,playing,starts,scene.text,segments,timings,part]);
  useEffect(()=>{onSegmentChange?.(part);},[part,onSegmentChange]);
  useEffect(()=>{const player=audio.current;const run=++generation.current;return()=>{generation.current=run+1;player?.pause();};},[part]);
  useEffect(()=>{pauseGate.current=disabled||paused;if(pauseGate.current){auto.current=false;audio.current?.pause();}},[disabled,paused]);
  useEffect(()=>{
    // Khi đổi đoạn: reset lỗi và tải lại; KHÔNG phát ngay vì blob chưa sẵn sàng
    setFailed(false);
    audio.current?.load();
  },[part]);
  useEffect(()=>{
    if(audio.current)audio.current.playbackRate=clampedRate;
  },[clampedRate,media.src,part]);
  // Phát tự động khi src mới (blob URL) đã sẵn sàng sau khi đổi đoạn
  useEffect(()=>{
    // Cờ tự phát chỉ tắt khi tiếng thật sự bắt đầu (onPlay), không tắt ngay lúc gọi play(): React dev gắn rồi gỡ rồi gắn lại màn,
    // lần gắn thứ hai gọi load() / pause() làm lời gọi play() đầu bị huỷ, nếu cờ đã tắt thì giọng kể im lặng sau "Để sau".
    if(auto.current&&media.src&&audio.current&&!pauseGate.current&&!conversationHold.current){void audio.current.play().catch(()=>{});}
  },[media.src]);
  // Huỷ cờ tự phát nếu tải media thất bại
  useEffect(()=>{
    if(media.failed)auto.current=false;
  },[media.failed]);
  const toggle=async()=>{
    if(!audio.current||disabled||lock.current||paused||conversationHold.current)return;
    if(!audio.current.paused){audio.current.pause();return;}
    lock.current=true;setBusy(true);const run=generation.current;
    // Đổi đoạn hay đổi trang giữa chừng vẫn phải nhả khoá, nếu không nút loa tắt luôn cho tới khi mở lại truyện.
    let allowed=false;
    try{allowed=await onListen();}finally{lock.current=false;setBusy(false);}
    if(run!==generation.current)return;
    if(allowed&&!pauseGate.current&&!conversationHold.current)void audio.current?.play().catch(()=>setFailed(true));
  };
  // Nút không dùng được khi đang tải media, lỗi, hoặc không có audio
  const unavailable=disabled||busy||!current?.audioUrl||paused||conversationPaused||media.loading||broken;
  // Một nút biểu tượng ở góc tranh: chưa có giọng hoặc không tải được thì nút mờ đi, không hiện chữ.
  return <div className="kid-narrator-corner" aria-label="Giọng kể">
    {current?.audioUrl&&<audio ref={audio} src={media.src??undefined} preload="metadata" aria-label={`Nghe đoạn ${current.segmentOrder+1}`} onTimeUpdate={report} onLoadedMetadata={()=>{const a=audio.current;if(!a)return;a.playbackRate=clampedRate;if(pendingSeek.current!==null){let s=pendingSeek.current;if(pendingRel.current>0&&a.duration){s=secondsAtChar(current?.text??scene.text,timings,pendingRel.current,a.duration);}a.currentTime=s;pendingSeek.current=null;pendingRel.current=0;}}} onPlay={()=>{if(audio.current)audio.current.playbackRate=clampedRate;auto.current=false;setPlaying(true);if(!timings.length)onNoHighlight?.();onPlayingChange?.(true);markKidActivity();report();void onEvent('TtsStarted',JSON.stringify({page:scene.sceneIndex+1,segmentOrder:current.segmentOrder}));}} onPause={()=>{setPlaying(false);onPlayingChange?.(false);}} onEnded={event=>{setPlaying(false);void onEvent('TtsCompleted',JSON.stringify({page:scene.sceneIndex+1,segmentOrder:current.segmentOrder,playedFullSegment:playedFullSegment(event.currentTarget)}));if(part<segments.length-1&&segments[part+1].audioUrl&&!disabled&&!paused){if((starts[part+1]??0)>=rangeRef.current.end){held.current=true;if(onPartEnd)auto.current=true;setPart(v=>v+1);onPartEnd?.();}else{auto.current=true;setPart(v=>v+1);}}else if(!segments.slice(part+1).some(s=>s.audioUrl))onSceneEnd?.();}} onError={()=>{setPlaying(false);setFailed(true);}}/>}
    <button type="button" className={`kid-narrate-btn${broken||!current?.audioUrl?' off':''}${playing?' on':''}`} aria-label={playing?'Tạm dừng':'Nghe truyện'} title={playing?'Tạm dừng':'Nghe truyện'} aria-pressed={playing} disabled={unavailable} onClick={()=>void toggle()}>{broken||!current?.audioUrl?<VolumeX aria-hidden="true"/>:playing?<Volume2 aria-hidden="true"/>:<Volume1 aria-hidden="true"/>}</button>
  </div>;
}
