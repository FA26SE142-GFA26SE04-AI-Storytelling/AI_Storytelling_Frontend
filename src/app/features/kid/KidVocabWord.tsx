'use client';
import {useCallback,useEffect,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {Bookmark,Check,Loader2,Sparkles,Square,Volume2} from 'lucide-react';
import {isAuthedMediaUrl,useAuthedMediaUrl} from '@/app/lib/useAuthedMediaUrl';
import type {VocabularyDefinition} from '@/app/types/childReading';

const POP_WIDTH=300;

/**
 * Một từ mới trong chữ truyện: gạch chân chấm vàng; rê chuột, chạm hoặc Tab tới thì hiện ô giải thích kèm nút Nghe và nút Lưu vào sổ tay.
 * Ô nổi vẽ ra body (khung chữ có thanh cuộn sẽ cắt mất), cuộn trang thì theo từ. Không tự phát âm khi mở để không ngắt giọng kể.
 */
export default function KidVocabWord({id,children,definition,busy,disabled,initialAudioUrl,onLookup,onEnsureAudio,onSave}:{
  id:number; children:ReactNode; definition:VocabularyDefinition|null; busy:boolean; disabled:boolean;
  initialAudioUrl?:string|null; onEnsureAudio?:(id:number)=>Promise<string|null>;
  onLookup:(id:number)=>void; onSave:()=>void;
}) {
  const ref=useRef<HTMLButtonElement>(null);
  const saveRef=useRef<HTMLButtonElement>(null);
  const hideTimer=useRef<number|undefined>(undefined);
  const audioRef=useRef<HTMLAudioElement|null>(null);
  const pendingPlayRef=useRef(false);
  // Tăng mỗi lần dừng: kết quả tải giọng về sau khi bé đã đóng ô thì bỏ, không phát chồng lên giọng kể.
  const requestRef=useRef(0);
  // Mở bằng bàn phím (Enter/Space) thì chuyển focus vào nút Lưu khi có nghĩa: ô nổi nằm cuối trang nên Tab không tới được.
  const [keyboard,setKeyboard]=useState(false);
  const [pos,setPos]=useState<{left:number;top?:number;bottom?:number}|null>(null);
  const [fetchedUrl,setFetchedUrl]=useState<string|null>(null);
  const [audioLoading,setAudioLoading]=useState(false);
  const [playing,setPlaying]=useState(false);
  const [audioError,setAudioError]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const def=definition?.vocabularyId===id?definition:null;
  const rawAudioUrl=def?.audioUrl??fetchedUrl??initialAudioUrl??null;
  const resolvedAudio=useAuthedMediaUrl(rawAudioUrl,undefined,attempt);

  const stopAudio=useCallback(()=>{
    requestRef.current++;
    pendingPlayRef.current=false;
    const current=audioRef.current;
    if(current){
      current.onended=null;
      current.onerror=null;
      current.pause();
      audioRef.current=null;
    }
    setPlaying(false);
    setAudioLoading(false);
  },[]);

  const playUrl=useCallback((src:string)=>{
    stopAudio();
    const audio=new Audio(src);
    audioRef.current=audio;
    setAudioError(false);
    setPlaying(true);
    audio.onended=()=>{if(audioRef.current===audio){audioRef.current=null;setPlaying(false);}};
    audio.onerror=()=>{if(audioRef.current===audio){audioRef.current=null;setPlaying(false);setAudioError(true);}};
    void audio.play().catch(()=>{
      if(audioRef.current===audio){audioRef.current=null;setPlaying(false);setAudioError(true);}
    });
  },[stopAudio]);

  const handleListen=async()=>{
    setAudioError(false);
    if(playing){stopAudio();return;}
    if(resolvedAudio.src){playUrl(resolvedAudio.src);return;}
    if(rawAudioUrl&&resolvedAudio.loading){pendingPlayRef.current=true;setAudioLoading(true);return;}
    if(resolvedAudio.failed){pendingPlayRef.current=true;setAudioLoading(true);setAttempt(n=>n+1);return;}
    if(!onEnsureAudio){setAudioError(true);return;}
    const request=requestRef.current;
    setAudioLoading(true);
    const url=await onEnsureAudio(id);
    if(requestRef.current!==request)return;
    if(!url){setAudioLoading(false);setAudioError(true);return;}
    setFetchedUrl(url);
    if(isAuthedMediaUrl(url)){pendingPlayRef.current=true;}
    else{setAudioLoading(false);playUrl(url);}
  };

  /** Vị trí ô nổi theo từ; từ đã ra khỏi màn hình thì null (đóng). Đủ chỗ phía dưới thì hiện dưới từ, không thì phía trên. */
  const place=()=>{
    const r=ref.current?.getBoundingClientRect();
    if(!r||r.bottom<0||r.top>window.innerHeight)return null;
    const left=Math.min(Math.max(8,r.left+r.width/2-POP_WIDTH/2),window.innerWidth-POP_WIDTH-8);
    return window.innerHeight-r.bottom>200?{left,top:r.bottom+8}:{left,bottom:window.innerHeight-r.top+8};
  };
  const open=!!pos;
  const show=()=>{
    window.clearTimeout(hideTimer.current);
    if(open)return;
    setPos(place());
    if(!def&&!disabled)onLookup(id);
  };
  const hide=()=>{window.clearTimeout(hideTimer.current);hideTimer.current=window.setTimeout(()=>setPos(null),180);};

  useEffect(()=>{
    if(!open)return;
    // Khung chữ tự cuộn theo giọng kể: ô nổi đi theo từ thay vì đóng.
    const follow=()=>setPos(place());
    const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')setPos(null);};
    window.addEventListener('scroll',follow,true); window.addEventListener('resize',follow); window.addEventListener('keydown',onKey);
    return()=>{window.removeEventListener('scroll',follow,true);window.removeEventListener('resize',follow);window.removeEventListener('keydown',onKey);};
  },[open]);
  useEffect(()=>{if(!open)stopAudio();},[open,stopAudio]);
  useEffect(()=>()=>{window.clearTimeout(hideTimer.current);stopAudio();},[stopAudio]);
  useEffect(()=>{if(keyboard&&pos&&def){saveRef.current?.focus();setKeyboard(false);}},[keyboard,pos,def]);
  useEffect(()=>{
    if(!pendingPlayRef.current)return;
    if(resolvedAudio.src){pendingPlayRef.current=false;setAudioLoading(false);playUrl(resolvedAudio.src);}
    else if(resolvedAudio.failed){pendingPlayRef.current=false;setAudioLoading(false);setAudioError(true);}
  },[resolvedAudio.src,resolvedAudio.failed,playUrl]);

  const canListen=(!!rawAudioUrl||!!onEnsureAudio)&&!disabled;
  const pop=pos&&(
    <span role="tooltip" id={`kid-vocab-${id}`} className="kid-vocab-pop" style={{...pos,width:POP_WIDTH}} onMouseEnter={show} onMouseLeave={hide}
      onClick={(e)=>e.stopPropagation()}
      onMouseDown={(e)=>e.preventDefault()/* bấm Lưu / Nghe không làm từ mất focus nên ô không tự đóng */}>
      <b className="kid-vocab-term"><Sparkles aria-hidden="true"/>{def?.term??children}</b>
      <span className="kid-vocab-def">{def?def.definition:busy?'Đang tìm nghĩa…':'Chưa tìm được nghĩa của từ này.'}</span>
      {(canListen||def)&&<span className="kid-vocab-actions">
        {canListen&&<button type="button" className="kid-btn3d is-sky kid-vocab-listen" aria-busy={audioLoading}
          aria-label={playing?'Dừng nghe phát âm':'Nghe phát âm từ này'} disabled={audioLoading} onClick={()=>void handleListen()}>
          {audioLoading?<Loader2 className="as-spin" aria-hidden="true"/>:playing?<Square aria-hidden="true"/>:<Volume2 aria-hidden="true"/>}
          {audioLoading?'Đang tải…':playing?'Dừng':'Nghe'}
        </button>}
        {def&&<button ref={saveRef} type="button" className="kid-btn3d is-gold kid-vocab-save" disabled={busy||disabled||def.isCollected} onClick={onSave} onBlur={hide}>
          {def.isCollected?<Check aria-hidden="true"/>:<Bookmark aria-hidden="true"/>}{def.isCollected?'Đã lưu':'Lưu'}
        </button>}
      </span>}
      {audioError&&<span className="kid-vocab-audio-err" role="status">Chưa phát được âm thanh.</span>}
    </span>
  );

  return <>
    <button ref={ref} type="button" className="kid-vocab" aria-describedby={pos?`kid-vocab-${id}`:undefined} aria-expanded={!!pos}
      onMouseEnter={show} onMouseLeave={hide} onFocus={show} onClick={(e)=>{e.stopPropagation();show();if(e.detail===0)setKeyboard(true);}}
      onBlur={(e)=>{if(!(e.relatedTarget instanceof Node&&document.getElementById(`kid-vocab-${id}`)?.contains(e.relatedTarget)))hide();}}>
      {children}
    </button>
    {pop&&createPortal(pop,document.body)}
  </>;
}
