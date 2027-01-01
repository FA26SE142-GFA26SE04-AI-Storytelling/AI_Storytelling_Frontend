'use client';
import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { aiStoryCreationService as api } from '@/app/services/aiStoryCreationService';
import type { OutlineVersionDto } from '@/app/types/aiStory';
/** `onUse`: cho dùng lại một bản cũ (không gọi AI); không truyền thì chỉ xem. */
export default function OutlineHistory({storyId,currentVersionNo,disabled,onUse}:{storyId:number;currentVersionNo?:number;disabled?:boolean;onUse?:(version:OutlineVersionDto)=>void}){
 const [versions,setVersions]=useState<OutlineVersionDto[]>([]);const [selected,setSelected]=useState<OutlineVersionDto|null>(null);const [busy,setBusy]=useState(false);const [note,setNote]=useState('');
 const list=async()=>{if(busy)return;setBusy(true);const r=await api.getOutlineVersions(storyId);setBusy(false);setVersions(r.data??[]);if(!r.success)setNote(r.message);};
 const toggle=async(versionNo:number)=>{if(busy)return;if(selected?.versionNo===versionNo){setSelected(null);return;}setBusy(true);const r=await api.getOutlineVersion(storyId,versionNo);setBusy(false);setSelected(r.data);if(!r.success)setNote(r.message);};
 return <><button type="button" className="btn btn-s" disabled={busy} onClick={()=>void list()}>Tải lịch sử dàn ý</button>{versions.map(v=><button type="button" className="btn btn-g" key={v.versionNo} disabled={busy} aria-expanded={selected?.versionNo===v.versionNo} onClick={()=>void toggle(v.versionNo)}>V{v.versionNo} · {v.title}</button>)}{selected&&<article><h4>{selected.title} · V{selected.versionNo}</h4><p>{selected.opening}</p><p>{selected.development}</p><p>{selected.ending}</p>{selected.lesson&&<p><b>Bài học:</b> {selected.lesson}</p>}{!onUse?<p className="sub">Bản lịch sử chỉ để xem.</p>:selected.versionNo===currentVersionNo?<p className="sub">Đây là bản đang dùng.</p>:<><button type="button" className="btn btn-s btn-c" disabled={busy||disabled} onClick={()=>onUse(selected)}><RotateCcw className="ic"/>Dùng lại bản này</button><p className="sub">Không gọi AI, không tốn lượt. Bản hiện tại vẫn còn trong lịch sử.</p></>}</article>}{note&&<p className="notice" role="status">{note}</p>}</>;
}
