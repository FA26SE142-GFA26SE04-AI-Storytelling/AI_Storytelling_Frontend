"use client";

import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import { storyHistoryService, type Author, type SavedVersion } from '@/app/services/storyHistoryService';
import type { PublicVersionComparisonDto } from '@/app/types/backendContracts';
import { lessonToShow } from '@/app/lib/storyRules';
import VersionComparison from '@/app/features/staff/VersionComparison';

type Props = {actor: Author; storyId: number};
const origin:Record<string,string>={Initial:'Bản đầu',Edit:'Chỉnh sửa',HumanEdited:'Tác giả sửa',
  Regenerate:'Tạo lại',AiRegenerated:'AI tạo lại',AiRefined:'AI hiệu chỉnh'};
const label=(v:SavedVersion)=>`V${v.versionNo}${v.isCurrent?' · Hiện tại':''} · ${origin[v.editType]??'Đã lưu'} · ${new Date(v.createdAt).toLocaleString('vi-VN')}`;

export default function StoryHistory({actor,storyId}:Props) {
  const [open,setOpen]=useState(false);
  return <>
    <button type="button" className="btn btn-s" onClick={()=>setOpen(true)}><History className="ic" aria-hidden/>Lịch sử và so sánh</button>
    {open && <Dialog title="Lịch sử phiên bản truyện" wide onClose={()=>setOpen(false)}>
      <HistoryBody key={actor+storyId} actor={actor} storyId={storyId}/>
    </Dialog>}
  </>;
}

function HistoryBody({actor,storyId}:Props) {
  const [list,setList]=useState<SavedVersion[]|null>(null);
  const [current,setCurrent]=useState(0);
  const [base,setBase]=useState(0);
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    const c=new AbortController();
    void storyHistoryService.list(actor,storyId,c.signal).then(r=>{
      if(c.signal.aborted)return;
      if(!r.success||!r.data){setError(r.message||'Chưa tải được lịch sử.');return;}
      const shown=r.data.filter(v=>v.showInList!==false);
      setList(shown);
      setCurrent(shown[0]?.id??0);
      setBase(shown[1]?.id??0);
    });
    return ()=>c.abort();
  },[actor,storyId,retry]);
  if(error)return <p role="alert">{error} <button className="btn btn-s" type="button" onClick={()=>{setError('');setRetry(n=>n+1);}}>Thử lại</button></p>;
  if(!list)return <p role="status">Đang tải các bản đã lưu…</p>;
  const chosen=list.find(v=>v.id===current);
  if(!chosen)return <p>Chưa có bản nội dung nào được lưu.</p>;
  const lesson=lessonToShow(chosen.lessonMessage,chosen.lesson);
  const older=list.filter(v=>v.versionNo<chosen.versionNo);
  return <div className="vh-history">
    <p className="sub">{list.length} bản đã lưu · Chỉ xem. Thay đổi chưa lưu chưa có trong lịch sử.</p>
    <div className="vh-bar">
      <label>Bản xem<select className="inp" value={current} onChange={e=>{
        const id=Number(e.target.value);
        setCurrent(id);setBase(list[list.findIndex(v=>v.id===id)+1]?.id??0);
      }}>{list.map(v=><option key={v.id} value={v.id}>{label(v)}</option>)}</select></label>
      {!!older.length && <label>So với<select className="inp" value={base} onChange={e=>setBase(Number(e.target.value))}>
        <option value={0}>Chỉ xem bản này</option>
        {older.map(v=><option key={v.id} value={v.id}>{label(v)}</option>)}
      </select></label>}
    </div>
    <details key={current+'-'+base} open={!base}>
      <summary>Đọc V{chosen.versionNo} · {chosen.title}</summary>
      {lesson.text && <p><b>{lesson.label}</b> · {lesson.text}</p>}
      <div className="vh-preview">{chosen.content}</div>
    </details>
    {base>0 && <Compare key={base+'-'+current} actor={actor} storyId={storyId} from={base} to={current}/>}
    {!older.length && <p className="sub">Đây là bản đầu tiên. Chọn một bản mới hơn để so sánh khi có thêm phiên bản.</p>}
  </div>;
}

function Compare({actor,storyId,from,to}:Props & {from:number;to:number}) {
  const [result,setResult]=useState<PublicVersionComparisonDto|null>(null);
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    const c=new AbortController();
    void storyHistoryService.compare(actor,storyId,from,to,c.signal).then(r=>{
      if(c.signal.aborted)return;
      if(r.success&&r.data)setResult(r.data);else setError(r.message||'Chưa so sánh được.');
    });
    return ()=>c.abort();
  },[actor,storyId,from,to,retry]);
  if(error)return <p role="alert">{error} <button className="btn btn-s" type="button" onClick={()=>{setError('');setRetry(n=>n+1);}}>Thử lại</button></p>;
  return result?<VersionComparison data={result}/>:<p role="status">Đang so sánh…</p>;
}
