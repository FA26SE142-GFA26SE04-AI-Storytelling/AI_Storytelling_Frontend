'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { aiStoryCreationService as api } from '@/app/services/aiStoryCreationService';
import type { MediaProgressDto, StoryMediaPackage } from '@/app/types/aiStory';
import { mediaIsGenerating } from './mediaPackage';
import { mediaBranchChanged } from './studioMediaState';

export function mediaPreviewMatches(pack:StoryMediaPackage, storyId:number, versionId:number|null, packageRevision?:number) {
  return pack.storyId===storyId&&(versionId===null||pack.storyVersionId===versionId)&&(packageRevision===undefined||pack.packageRevision===packageRevision);
}

export async function loadStudioMediaPreview(storyId:number,versionId:number|null,packageRevision:number|undefined,signal:AbortSignal) {
  const response=await api.getMediaPackage(storyId,signal);
  if(signal.aborted)return null;
  const valid=response.success&&response.data&&mediaPreviewMatches(response.data,storyId,versionId,packageRevision);
  return {pack:valid?response.data:null,error:valid?null:!response.success?response.message||'Không tải được gói ảnh và âm thanh.':'Gói media chưa khớp phiên bản hoặc revision đang xem. Hãy tải lại tiến trình và media.'};
}

/**
 * Bộ nhớ tạm gói media theo truyện + phiên bản + trạng thái tiến trình (sống đến khi tải lại trang): đổi tab rồi quay lại thì dùng ngay.
 * Khóa chứa revision và số tranh/giọng đã xong nên gói đổi là tự lấy mới; đường dẫn là URL có chữ ký nên chỉ giữ 5 phút.
 * Bấm "Tải lại" (refresh) thì bỏ qua bộ nhớ tạm.
 */
const PACK_CACHE = new Map<string, { pack: StoryMediaPackage; at: number }>();
const PACK_TTL_MS = 5 * 60_000;

type KnownUrl = { url: string; at: number };
/**
 * Trong lúc đang tạo, mỗi mục xong là tải lại gói và Backend ký lại mọi đường dẫn. Mục đã có thì giữ đường dẫn đang dùng
 * (cùng assetId là cùng tệp), để tranh đang xem không tải lại và giọng đang nghe không bị ngắt.
 * `at`: lúc lấy đường dẫn cũ nhất còn trong gói, dùng để tính hạn bộ nhớ tạm.
 */
export function keepMediaUrls(pack: StoryMediaPackage, known: Map<number, KnownUrl>, now: number): { pack: StoryMediaPackage; at: number } {
  let at = now;
  const keep = <T extends { assetId: number | null; status: string; url: string | null }>(item: T): T => {
    if (item.assetId === null || item.status !== 'Ready' || !item.url) return item;
    const old = known.get(item.assetId);
    if (!old || now - old.at >= PACK_TTL_MS) { known.set(item.assetId, { url: item.url, at: now }); return item; }
    at = Math.min(at, old.at);
    return { ...item, url: old.url };
  };
  return { pack: { ...pack, scenes: pack.scenes.map(scene => ({ ...scene, illustrations: scene.illustrations.map(keep), audio: scene.audio?.map(keep) })) }, at };
}

/** Progress counts are independent of the authorized, signed media package. */
export function useStudioMediaPreview(storyId:number, versionId:number|null, progress:MediaProgressDto|null, enabled=true) {
  const [result,setResult]=useState<{storyId:number;versionId:number|null;pack:StoryMediaPackage|null;error:string|null;loading:boolean}>({storyId,versionId,pack:null,error:null,loading:true});
  const [revision,setRevision]=useState(0);
  const force=useRef(false);
  const known=useRef(new Map<number,KnownUrl>());
  const refresh=useCallback(()=>{force.current=true;setRevision(v=>v+1);},[]);
  const audioState=mediaBranchChanged(progress?.audio),imageState=mediaBranchChanged(progress?.images);
  const generating=!!progress&&mediaIsGenerating(progress)&&!progress.isGenerated;
  useEffect(()=>{
    if(!enabled){setResult({storyId,versionId,pack:null,error:null,loading:false});return;}
    const key=[storyId,versionId,progress?.packageRevision,progress?.readyIllustrations,progress?.readyAudio,progress?.isGenerated,progress?.isAwaitingConfirmation,progress?.isConfirmed,progress?.isReady,progress?.jobStatus,progress?.errorCode,audioState,imageState].join(':');
    const bypass=force.current; force.current=false;
    const hit=bypass?undefined:PACK_CACHE.get(key);
    if(hit&&Date.now()-hit.at<PACK_TTL_MS){setResult({storyId,versionId,pack:hit.pack,error:null,loading:false});return;}
    // Chỉ giữ đường dẫn khi còn đang tạo; tạo xong hoặc bấm tải lại thì lấy đường dẫn mới, đủ hạn để xem và xác nhận.
    if(bypass||!generating)known.current.clear();
    const controller=new AbortController();
    setResult(previous=>({storyId,versionId,pack:previous.pack&&mediaPreviewMatches(previous.pack,storyId,versionId,progress?.packageRevision)?previous.pack:null,error:null,loading:true}));
    void loadStudioMediaPreview(storyId,versionId,progress?.packageRevision,controller.signal).then(result=>{
      if(!result||controller.signal.aborted)return;
      const kept=result.pack&&keepMediaUrls(result.pack,known.current,Date.now());
      if(kept)PACK_CACHE.set(key,kept);
      setResult({storyId,versionId,pack:kept?.pack??null,error:result.error,loading:false});
    });
    return()=>controller.abort();
  },[storyId,versionId,revision,progress?.packageRevision,progress?.readyIllustrations,progress?.readyAudio,progress?.isGenerated,progress?.isAwaitingConfirmation,progress?.isConfirmed,progress?.isReady,progress?.jobStatus,progress?.errorCode,audioState,imageState,generating,enabled]);
  const matches=result.storyId===storyId&&result.versionId===versionId&&(!result.pack||progress?.packageRevision==null||result.pack.packageRevision===progress.packageRevision);
  return {...(matches?result:{pack:null,error:null,loading:true}),refresh};
}
