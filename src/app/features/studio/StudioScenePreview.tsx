'use client';
import { useRef, useState } from 'react';
import { AudioLines, ChevronDown, ImagePlus, Pause, Play, RefreshCw, Undo2 } from 'lucide-react';
import IconButton from '@/app/components/IconButton';
import Frog from '@/app/components/brand/Frog';
import type { StoryMediaPackage } from '@/app/types/aiStory';
import { mediaItemStopped } from '@/app/features/story-workflow/mediaIssues';
type Scene=StoryMediaPackage['scenes'][number];
/** Thao tác tạo lại / giữ bản cũ lấy từ useMediaPackage; không truyền thì không hiện nút. */
export type SceneMediaActions={busy:boolean;locked:boolean;replacements:NonNullable<StoryMediaPackage['replacements']>;regenerate:(kind:'illustration'|'audio',assetId:number,narrationPreview?:boolean)=>void;keepCurrent:(candidateAssetId:number)=>void};

const clock=(seconds:number)=>`${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`;

/**
 * Một thanh nghe cho cả cảnh, dù giọng đọc gồm nhiều file: thời gian và chỗ tua tính trên tổng độ dài các file.
 * File nào lỗi thì dừng ở đó và báo qua `onFailed`.
 */
function SceneNarration({urls,label,onFailed}:{urls:string[];label:string;onFailed:(url:string|null)=>void}) {
  // Mỗi file một thẻ audio: file sau tải sẵn trong lúc file trước đang đọc nên nối vào ngay, không khựng để chờ tải.
  const players=useRef<(HTMLAudioElement|null)[]>([]);
  const current=useRef(0);
  const [started,setStarted]=useState<number|null>(null);
  const [playing,setPlaying]=useState(false);
  const [durations,setDurations]=useState<Record<number,number>>({});
  const [position,setPosition]=useState(0);
  const known=urls.every((_,i)=>durations[i]>0);
  const startOf=(part:number)=>urls.slice(0,part).reduce((sum,_,i)=>sum+(durations[i]??0),0);
  const total=startOf(urls.length);
  const playFrom=(part:number,at:number,play=true)=>{
    const player=players.current[part];
    if(!player)return;
    current.current=part;
    players.current.forEach(other=>{if(other!==player)other?.pause();});
    onFailed(null);
    setStarted(part);
    setPosition(startOf(part)+at);
    // Lần tải trước bị lỗi thì tải lại; vẫn không mở được thì onError báo.
    if(player.error)player.load();
    else if(player.currentTime!==at)player.currentTime=at;
    // Trình duyệt chặn phát thì nút trở về "Nghe tiếp".
    if(play)void player.play().catch(()=>{if(current.current===part&&player.paused)setPlaying(false);});
  };
  const toggle=()=>{
    const player=players.current[current.current];
    if(playing)player?.pause();
    else if(started===null||!player||player.error)playFrom(current.current,0);
    else void player.play().catch(()=>setPlaying(false));
  };
  const seek=(to:number)=>{
    let part=0;
    while(part<urls.length-1&&to>=startOf(part+1))part++;
    // Chừa một chút ở cuối để kéo hết thanh vẫn còn tiếng, không kẹt ở vị trí đã hết file.
    playFrom(part,Math.max(0,Math.min(to-startOf(part),durations[part]-0.1)),playing);
  };
  return <div className="studio-narration" role="group" aria-label={label}>
    <IconButton icon={playing?Pause:Play} className="btn btn-p" label={playing?'Tạm dừng':started===null?'Nghe cả cảnh':'Nghe tiếp'} onClick={toggle}/>
    <input type="range" className="range" min={0} max={total||1} step="any" value={Math.min(position,total||1)} disabled={!known}
      aria-label="Vị trí đang nghe" aria-valuetext={`${clock(position)} trên ${clock(total)}`} onChange={e=>seek(Number(e.target.value))}/>
    <span className="sub studio-narration-time">{clock(position)} / {known?clock(total):'–:––'}</span>
    {urls.map((url,i)=><audio key={url} ref={el=>{
        players.current[i]=el;
        // Độ dài có thể đã đọc xong trước khi React gắn sự kiện.
        if(el&&el.duration>0&&Number.isFinite(el.duration)&&durations[i]===undefined)setDurations(d=>d[i]===undefined?{...d,[i]:el.duration}:d);
      }} src={url} preload={started!==null&&i<=started+1?'auto':'metadata'}
      onDurationChange={e=>{const length=e.currentTarget.duration;if(Number.isFinite(length)&&length>0)setDurations(d=>({...d,[i]:length}));}}
      onTimeUpdate={e=>{if(current.current===i)setPosition(startOf(i)+e.currentTarget.currentTime);}}
      onPlay={()=>{if(current.current===i)setPlaying(true);}}
      // Hết file cũng phát sự kiện pause; khi đó onEnded chuyển sang file sau, nút không nháy về "Nghe tiếp".
      onPause={e=>{if(current.current===i&&!e.currentTarget.ended)setPlaying(false);}}
      onEnded={()=>{if(current.current!==i)return;if(i+1<urls.length)playFrom(i+1,0);else{current.current=0;setPlaying(false);setStarted(null);setPosition(0);}}}
      onError={()=>{if(current.current===i&&started!==null){setPlaying(false);onFailed(url);}}}/>)}
  </div>;
}

/** `generating`: hệ thống đang vẽ tranh / tạo giọng đọc; chỗ chưa có tranh hoặc giọng thì con ếch ngồi chờ thay vì báo "chưa có". */
export default function StudioScenePreview({scene,text,loading,onReload,actions,generating=false,imagesStopped=false}:{scene:Scene|undefined;text:string;loading:boolean;onReload:()=>void;actions?:SceneMediaActions;generating?:boolean;imagesStopped?:boolean}) {
  const [selected,setSelected]=useState(0);
  const [failed,setFailed]=useState<string|null>(null);
  /** Ảnh đã tải xong; chưa khớp ảnh đang chọn thì hiện vòng tải, ảnh ẩn đi để không lộ ảnh cũ. */
  const [loadedUrl,setLoadedUrl]=useState<string|null>(null);
  const [failedAudio,setFailedAudio]=useState<string|null>(null);
  const [audioReload,setAudioReload]=useState(0);
  const controls=useRef<HTMLDivElement>(null);
  const audioParts=scene?.audio?.slice().sort((a,b)=>a.segmentOrder-b.segmentOrder)??[];
  const partUrls=audioParts.flatMap(a=>a.status==='Ready'&&a.url?[a.url]:[]);
  // Chỉ gom lại khi mọi đoạn nghe được; còn đoạn chờ hoặc hỏng thì hiện đủ danh sách để thấy ngay.
  const wholeScene=audioParts.length>1&&partUrls.length===audioParts.length;
  const illustrations=scene?.illustrations.slice().sort((a,b)=>a.beatOrder-b.beatOrder)??[];
  const image=illustrations[selected];
  const audioFailed=failedAudio!==null&&!!scene?.audio?.some(a=>a.url===failedAudio);
  const url=image?.status==='Ready'?image.url:null;
  /** Tranh đang xem đã dừng (hỏng / chờ kiểm tra): không còn "đang vẽ" dù các mục khác của gói vẫn đang chạy. */
  const imageStopped=!url&&mediaItemStopped(image?.status);
  // Backend chỉ nhận tạo lại khi không còn việc tạo media nào đang chạy cho truyện (MEDIA_JOB_ACTIVE).
  const canChange=!!actions&&!actions.busy&&!actions.locked&&!generating;
  const regenLabel=(what:string)=>generating?`Có thể tạo lại ${what} sau khi hệ thống tạo xong các mục còn lại`:`Tạo lại ${what} bằng AI`;
  // Nút tải lại chỉ cần khi có sự cố (ảnh/tiếng không mở được hoặc chưa có ảnh); mọi thứ đang xem được bình thường thì ẩn đi.
  const needReload=audioFailed||(!url&&!generating)||failed===url;
  const failedReplacements=actions?.replacements.filter(r=>['Failed','ManualReview'].includes(r.status))??[];
  const audioRows=audioParts.map((a,index)=><div className="studio-audio-part" key={a.segmentId}>
      {audioParts.length>1&&<p className="studio-audio-name" title={a.text}><b>Đoạn {index+1}</b> {a.text}</p>}
      <div className="row studio-audio-row">
        {a.url&&a.status==='Ready'?(audioParts.length===1
          ?<SceneNarration key={`${a.url}:${audioReload}`} urls={[a.url]} label={`Nghe cả cảnh ${(scene?.sceneIndex??0)+1}`} onFailed={setFailedAudio}/>
          :<audio key={`${a.url}:${audioReload}`} controls preload="none" src={a.url} aria-label={`Nghe cảnh ${(scene?.sceneIndex??0)+1}, đoạn ${index+1}`} onError={()=>setFailedAudio(a.url)}/>):mediaItemStopped(a.status)?<p className="notice err" data-inline-notice role="alert">Chưa tạo được giọng đọc đoạn này.</p>
          :generating&&a.status!=='Ready'?<div className="studio-audio-wait" role="status" aria-label="Đang tạo giọng đọc"><Frog size={48} mood="think"/><b>Đang tạo giọng đọc…</b></div>:<p className={a.status==='Ready'?'notice err':'sub'} role="status">{a.status==='Ready'?'Giọng đọc đã tạo nhưng chưa có URL nghe.':'Đoạn giọng đọc này chưa sẵn sàng.'}</p>}
        {actions&&a.status==='Ready'&&<IconButton icon={AudioLines} label={regenLabel('giọng đọc đoạn này')} disabled={!canChange} onClick={()=>actions.regenerate('audio',a.segmentId)}/>}
        {actions&&a.canPreviewNarration&&<button className="btn btn-s" disabled={!canChange} onClick={()=>actions.regenerate('audio',a.segmentId,true)}>Thử giọng kể diễn cảm</button>}
        {(a.isNarrationPreview||!!a.narrationDirectionSource)&&<span className="sub">{a.narrationDirectionSource==='ai'?'Bản kể diễn cảm · AI':'Bản kể diễn cảm'}</span>}
        {actions&&a.isNarrationPreview&&actions.replacements.some(r=>r.candidateAssetId===a.assetId&&r.status==='Applied')&&
          <button className="btn btn-s" disabled={!canChange} onClick={()=>{if(a.assetId!==null)actions.keepCurrent(a.assetId);}}>Khôi phục giọng cũ</button>}
      </div>
    </div>);
  return <div className="studio-scene">
    <div className="art studio-media-art">
      <div className="studio-media-frame">
      {url&&failed!==url ?
        // Signed storage URLs support arbitrary authorized storage hosts.
        // eslint-disable-next-line @next/next/no-img-element
        <img key={url} className={`studio-media-image${loadedUrl===url?'':' loading'}`} src={url} ref={el=>{if(el?.complete&&el.naturalWidth>0)setLoadedUrl(url);}} onLoad={()=>setLoadedUrl(url)} alt={`Tranh ${selected+1} của cảnh ${(scene?.sceneIndex??0)+1}`} onError={()=>setFailed(url)}/>
        : imageStopped ?<div className="studio-media-wait" role="alert"><Frog size={132} mood="think"/><b className="display">Chưa vẽ được tranh này</b><p className="notice err" data-inline-notice>{generating&&!imagesStopped?'Có thể thử lại sau khi hệ thống tạo xong các mục còn lại.':'Bấm "Thử lại" để AI vẽ lại tranh này.'}</p></div>
        : generating&&!url ? <div className="studio-media-wait" role="status" aria-label="Đang vẽ tranh"><Frog size={132} mood="think"/><b className="display">Đang vẽ tranh…</b></div>
        : <p className="studio-media-placeholder" role="status">{loading?'Đang tải tranh và giọng đọc…':failed===url&&url?'Không mở được ảnh. URL có thể hết hạn hoặc máy chủ lưu trữ đang lỗi.':image?.status==='Ready'?'Ảnh đã được tạo nhưng gói media chưa có URL xem.':'Chưa có ảnh sẵn sàng để hiển thị cho cảnh này.'}</p>}
      {/* Backend chỉ tạo lại mục đã Ready (MEDIA_NOT_IN_CURRENT_VERSION); mục hỏng đi qua nút "Thử lại". */}
      {actions&&image?.status==='Ready'&&<IconButton icon={ImagePlus} label={regenLabel('tranh này')} className="btn btn-s studio-media-regen" disabled={!canChange} onClick={()=>actions.regenerate('illustration',image.beatId)}/>}
      {url&&failed!==url&&loadedUrl!==url&&<div className="studio-media-loading" role="status" aria-label="Đang tải tranh"><span className="studio-media-spin" aria-hidden="true"/></div>}
      </div>
    </div>
    {/* Cột phải: chữ của cảnh ở trên, nút chọn tranh và nghe giọng đọc ở dưới. */}
    <div className="studio-scene-side">
    <div className="studio-media-text">{text}</div>
    <div className="studio-scene-controls" ref={controls} onPlayCapture={e=>controls.current?.querySelectorAll('audio').forEach(other=>{if(other!==e.target)other.pause();})}>
      {illustrations.length>1&&<div className="row" aria-label="Chọn tranh trong cảnh">{illustrations.map((i,index)=><button className="btn btn-s" key={i.beatId} aria-pressed={index===selected} onClick={()=>{setSelected(index);setFailed(null);}}>Tranh {index+1}</button>)}</div>}
      {wholeScene?<div className="studio-listen">
        <SceneNarration key={`${audioReload}:${partUrls.join()}`} urls={partUrls} label={`Nghe cả cảnh ${(scene?.sceneIndex??0)+1}`} onFailed={setFailedAudio}/>
        <details className="studio-audio-parts"><summary><ChevronDown className="ic" aria-hidden/>Sửa giọng đọc từng đoạn</summary><div>{audioRows}</div></details>
      </div>:audioParts.length===1&&partUrls.length===1?<div className="studio-listen">{audioRows}</div>:audioRows}
      {scene&&!scene.audio?.length&&(generating
        ?<div className="studio-audio-wait" role="status" aria-label="Đang tạo giọng đọc"><Frog size={48} mood="think"/><b>Đang tạo giọng đọc…</b></div>
        :<p className="sub">Gói media chưa có giọng đọc cho cảnh này.</p>)}
      {audioFailed&&<p className="notice err" role="alert">Không mở được giọng đọc{audioParts.length>1?` đoạn ${audioParts.findIndex(a=>a.url===failedAudio)+1}`:''}. Hãy tải lại URL media và thử nghe lại.</p>}
      {failedReplacements.map(r=><div className="notice warn" data-inline-notice key={r.candidateAssetId}><p>Bản tạo lại {r.type==='Illustration'?'tranh':'giọng đọc'} chưa đạt.</p><button className="btn btn-s" disabled={!canChange} onClick={()=>actions?.keepCurrent(r.candidateAssetId)}><Undo2 className="ic" aria-hidden />Giữ bản cũ</button></div>)}
      {needReload&&<div className="studio-reload"><IconButton icon={RefreshCw} label="Tải lại ảnh và giọng đọc (lấy lại đường dẫn, không tạo mới)" disabled={loading} onClick={()=>{setFailedAudio(null);setAudioReload(n=>n+1);onReload();}}/></div>}
    </div>
    </div>
  </div>;
}
