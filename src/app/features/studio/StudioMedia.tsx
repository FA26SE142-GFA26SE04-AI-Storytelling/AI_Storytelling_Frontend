"use client";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Check, CircleAlert, Image as ImageIcon, ImagePlus, Images, RefreshCw, Volume2 } from "lucide-react";
import AsidePane from "@/app/components/shell/AsidePane";
import { aiStoryCreationService as api } from "@/app/services/aiStoryCreationService";
import { useStoryReview } from "@/app/features/story-workflow/useStoryReview";
import { coverFor, splitScenes } from "@/app/lib/storyView";
import { storyService } from "@/app/services/storyService";
import { CoverPickerPanel, prefetchCoverPictures } from "@/app/features/created/CoverPickerDialog";
import "@/app/styles/features/created/created.css";
import "@/app/styles/features/authoring/authoring.css";
import { useStudioMediaPreview } from '@/app/features/story-workflow/useStudioMediaPreview';
import { isReadingOnly } from "@/app/lib/storyRules";
import type { useMediaProgress } from "./useStoryPipeline";
import { usePop, useRiseIn } from "@/app/lib/motion";
import { useMediaPackage } from '@/app/features/story-workflow/useMediaPackage';
import StudioScenePreview from './StudioScenePreview';
import StorytellingWorkspace, { StorytellingSummary, StorytellingTabs, type StorytellingView } from './StorytellingWorkspace';
import { useStorytellingPackage } from './useStorytellingPackage';
import { mediaCanRetry, mediaImagesStopped, mediaIsGenerating } from '@/app/features/story-workflow/mediaPackage';
import StudioCompletion from './StudioCompletion';
import { useAccessLookup } from "@/app/features/staff/staffAccess";
import MediaIssues from './MediaIssues';
import { useSkipInteraction } from '@/app/features/story-workflow/useSkipInteraction';
import { audioBranchDisplay, listeningProgressRows, mediaPackageDisplay, sceneMediaReady } from '@/app/features/story-workflow/studioMediaState';

type Props = { storyId: number; media: ReturnType<typeof useMediaProgress> };

/**
 * Sau khi duyệt (Phase 5): xem lại từng cảnh trong lúc hệ thống vẽ tranh và tạo giọng đọc.
 * Luôn trả về đủ hai khung (vùng xem truyện + cột phải), kể cả lúc đang tải, để khung viền không đổi kích thước giữa các state.
 */
export default function StudioMedia({ storyId, media }: Props) {
  const r = useStoryReview(storyId);
  const { bundle, error } = r;
  const canMedia = useAccessLookup()("media.generate").state !== "Hidden";
  const [active, setActive] = useState(0);
  const [retryBusy,setRetryBusy]=useState(false);
  const [retryNote,setRetryNote]=useState('');
  const retryLock=useRef(false);
  const sideRef = useRiseIn<HTMLDivElement>(".prep-stat, .ck, .prep-scene", [bundle ? 1 : 0], { delay: 35, distance: 10 });
  const m = media.data;
  const display=mediaPackageDisplay(m);
  const audio=audioBranchDisplay(m);
  const preview=useStudioMediaPreview(storyId,bundle?.summary.storyVersionId??m?.approvedStoryVersionId??null,m,canMedia);
  // Hội thoại với người kể: dữ liệu dùng chung cho tab giữa và phần tóm tắt cột phải.
  const canTalk=!!preview.pack?.canPrepareStorytelling;
  const conversation=useStorytellingPackage({storyId,scope:preview.pack?.storyVersionId,disabled:!canMedia,autoLoad:canTalk});
  const [view,setView]=useState<StorytellingView>('media');
  const talking=canTalk&&view==='conversation';
  const mediaScenes=useMemo(()=>preview.pack?.scenes.slice().sort((a,b)=>a.sceneIndex-b.sceneIndex)??[],[preview.pack]);
  const scenes=useMemo(()=>mediaScenes.length?mediaScenes.map(s=>s.text??''):(bundle?splitScenes(bundle.story.content):[]),[mediaScenes,bundle]);
  const sceneIndex=Math.min(active,Math.max(0,scenes.length-1));
  const currentScene=mediaScenes[sceneIndex];
  const reload=()=>{preview.refresh();media.refresh();};
  const retry=async()=>{
    if(retryLock.current)return;
    retryLock.current=true;setRetryBusy(true);setRetryNote('');
    try {
      const response=await api.retryMedia(storyId);
      setRetryNote(response.success?'Đã yêu cầu thử lại các mục chưa hoàn tất.':response.message||'Chưa gửi được yêu cầu. Hãy tải lại trạng thái trước khi thử tiếp.');
      reload();
    } finally {retryLock.current=false;setRetryBusy(false);}
  };
  const skip=useSkipInteraction(storyId,reload);
  const mp=useMediaPackage({storyId,versionId:m?.approvedStoryVersionId,onChanged:reload,source:preview.pack});
  // Truyện đã sẵn sàng (gói media đã xác nhận) thì không hiện nút tạo lại nữa: gói đã chốt, muốn đổi phải làm lại từ bước duyệt.
  const sceneActions=canMedia&&preview.pack&&!m?.isConfirmed&&!m?.isReady?{busy:mp.busy,locked:mp.uncertain,replacements:preview.pack.replacements??[],regenerate:(k:'illustration'|'audio',id:number,narrationPreview?:boolean)=>void mp.regenerate(k,id,narrationPreview),keepCurrent:(id:number)=>void mp.keepCurrent(id)}:undefined;
  const statusText=!canMedia ? "" : m ? (m.isReady ? "" : m.isAwaitingConfirmation ? "Xem tranh, nghe giọng đọc rồi xác nhận để hoàn tất truyện." : mediaCanRetry(m) ? "" : "Đang tạo, bạn có thể rời màn hình này. Cảnh có dấu tích đã xong, xem trước được ngay.") : media.error ?? "Đang kiểm tra…";
  // Tải sẵn tranh và giọng đọc của cảnh đang xem và cảnh kế để đổi cảnh không phải chờ.
  const warm=useRef<(HTMLImageElement|HTMLAudioElement)[]>([]);
  useEffect(()=>{
    const items:(HTMLImageElement|HTMLAudioElement)[]=[];
    for(const scene of [mediaScenes[sceneIndex],mediaScenes[sceneIndex+1]]){
      if(!scene)continue;
      for(const x of scene.illustrations){if(x.status==='Ready'&&x.url){const im=new Image();im.src=x.url;items.push(im);}}
      const au=scene.audio?.find(a=>a.status==='Ready'&&a.url);
      if(au?.url){const el=new Audio();el.preload='auto';el.src=au.url;items.push(el);}
    }
    warm.current=items;
  },[mediaScenes,sceneIndex]);
  const total = m ? m.requiredIllustrations || m.sceneCount : 0;
  const count = (n: number | undefined) => (bundle && n !== undefined ? n : "…");
  // Ảnh bìa: chọn từ tranh của chính truyện, mở được khi mọi tranh đã vẽ xong. Lưu xong thì tải lại truyện để thấy bìa mới.
  const picturesReady = canMedia && !!m && total > 0 && m.readyIllustrations >= total;
  const [cover, setCover] = useState<string | null>(null);
  const [pickingCover, setPickingCover] = useState(false);
  const [coverTick, setCoverTick] = useState(0);
  const coverRef = usePop<HTMLDivElement>(pickingCover, 0.96);
  useEffect(() => {
    if (!picturesReady) return;
    let alive = true;
    void storyService.getStoryById(storyId).then((res) => { if (alive && res.success) setCover(res.data?.coverImageUrl ?? null); });
    return () => { alive = false; };
  }, [storyId, picturesReady, coverTick]);
  const step = (done: boolean, label: string, detail: string, Icon: typeof Check) => (
    <div className="ck"><span className={`st ${done ? "ok" : "warn"}`}>{done ? <Check /> : <Icon />}</span>{label}<small>{detail}</small></div>
  );

  return (
    <>
      <div className="center">
        {canMedia && m && mediaCanRetry(m) && <button className="btn btn-p studio-retry-corner" disabled={retryBusy} onClick={() => void retry()}><RefreshCw className="ic" />{retryBusy ? 'Đang gửi…' : 'Thử lại'}</button>}
        {canTalk && <StorytellingTabs value={view} onChange={setView} conversation={conversation} />}
        {bundle ? (
          <div className="board" hidden={talking}>
            <div className="board-stack">
              <div className="artwrap">
                {preview.error&&<p className="notice err" role="alert">{preview.error}</p>}
                <StudioScenePreview key={`${storyId}:${preview.pack?.storyVersionId}:${preview.pack?.packageRevision}:${currentScene?.sceneId}:${sceneIndex}`} scene={currentScene} text={scenes[sceneIndex]??''} loading={preview.loading} onReload={reload} actions={sceneActions} generating={!!m && mediaIsGenerating(m)} imagesStopped={!!m && mediaImagesStopped(m)}/>
              </div>
              {/* Khung Ảnh bìa nằm ngay dưới cảnh, cùng kiểu với màn Creator (rỗng thì ẩn); bấm chọn thì mở rộng tại chỗ. */}
              <div className="center-dock">
                {picturesReady && (
                  <div ref={coverRef} className={`pa-cover${pickingCover ? ' expanded' : ''}`} role="group" aria-label="Ảnh bìa">
                    {pickingCover
                      ? <CoverPickerPanel inline storyId={storyId} cover={cover} onClose={() => setPickingCover(false)} onSaved={(next) => { if (next !== undefined) setCover(next); setCoverTick((n) => n + 1); }} />
                      : <>
                        <b>Ảnh bìa</b>
                        <div className="edit-story-cover">
                          <div className="edit-story-cover-preview" role="img" aria-label="Ảnh bìa hiện tại" style={{ background: coverFor(cover) }} />
                          <button type="button" className="btn btn-s" onPointerEnter={() => prefetchCoverPictures(storyId)} onFocus={() => prefetchCoverPictures(storyId)} onClick={() => setPickingCover(true)}><ImagePlus className="ic" />{cover ? "Đổi ảnh bìa" : "Chọn ảnh bìa"}</button>
                        </div>
                        {cover === null && <span className="notice warn" role="status">Truyện chưa có ảnh bìa. Hãy chọn một tranh trong truyện.</span>}
                      </>}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="board" hidden={talking}>
            <div className="empty">
              {error
                ? <><CircleAlert style={{ color: "var(--danger)" }} /><b className="display">Không tải được truyện</b><span>{error}</span><button className="btn btn-s" onClick={() => void r.refresh()}>Thử lại</button></>
                : <span>Đang tải truyện…</span>}
            </div>
          </div>
        )}
        {canTalk && <StorytellingWorkspace conversation={conversation} hidden={!talking} />}
      </div>

      <AsidePane title="Chuẩn bị cho bé" icon={Images} bodyRef={sideRef}>
          <div className="studio-actions">
            {!canMedia&&<p className="notice warn" role="status" data-inline-notice>Quản trị viên đã tắt quyền sinh tranh và âm thanh của bạn.</p>}
            {statusText&&<p role="status">{statusText}</p>}
            {(media.timedOut||media.error)&&<div className="notice warn" role="status"><p>{media.timedOut?'Chưa nhận được kết quả cuối cùng. Việc tạo media có thể vẫn đang chạy.':media.error}</p><button className="btn btn-s" onClick={reload}>Tiếp tục theo dõi</button></div>}
            {retryNote&&<p className="notice" role="status">{retryNote}</p>}
            {mp.note&&<p className="notice" role="status">{mp.note}</p>}
            {mp.uncertain&&<p className="notice warn" role="status">Chưa rõ kết quả thao tác. Hãy tải lại ảnh và giọng đọc rồi mới thử lại.</p>}
            {bundle&&<StudioCompletion pack={preview.loading?null:preview.pack} progress={m} onChanged={reload}/>}
          </div>
          <section className="prep-group" aria-label="Tiến độ">
            <div className="sec-h"><span>Tiến độ</span></div>
            <div className="prep-list">
              {step(true, "Đã duyệt nội dung", "", Check)}
              {step(!!m && total > 0 && m.readyIllustrations >= total, "Tranh minh hoạ", m ? `${m.readyIllustrations}/${total}` : "…", ImageIcon)}
              {step(audio.done, audio.label, audio.nextRetryAt ? `${audio.detail} · thử lại lúc ${new Date(audio.nextRetryAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : audio.detail, Volume2)}
              {listeningProgressRows(m).map(row => <Fragment key={row.kind}>{step(row.done, row.label, `${row.ready}/${row.required}`, row.kind === 'image' ? ImageIcon : Volume2)}</Fragment>)}
              {step(display.kind==='ready', display.label, "", Check)}
            </div>
            <MediaIssues skip={{ busy: skip.busy, note: skip.note, run: id => void skip.run(id) }} progress={m} pack={preview.pack} retry={m && !m.isConfirmed && !m.isReady ? {
              run: () => void retry(), disabled: retryBusy,
              blockedReason: mediaCanRetry(m) ? null : 'Có thể thử lại sau khi hệ thống tạo xong các mục còn lại.',
            } : undefined} onSelectScene={(id, index) => {
              const position = mediaScenes.findIndex(s => s.sceneId === id);
              setView('media');
              if (position >= 0) setActive(position);
              else if (index >= 0 && index < scenes.length) setActive(index);
            }}/>
          </section>
          {canTalk && <StorytellingSummary conversation={conversation} onOpen={() => setView('conversation')} />}
          <section className="prep-group" aria-label="Nội dung">
            <div className="sec-h"><span>Nội dung</span></div>
            <div className="prep-stats">
              {bundle && isReadingOnly(bundle.summary.outputMode) ? (
                <div className="prep-stat wide"><small>Kiểu truyện</small><b>Chỉ đọc/nghe</b></div>
              ) : (
                <>
                  <div className="prep-stat"><small>Từ vựng</small><b>{count(bundle?.vocabulary.items.length)}</b></div>
                  <div className="prep-stat"><small>Câu hỏi</small><b>{count(bundle?.quiz.items.length)}</b></div>
                  <div className="prep-stat"><small>Tương tác lúc nghe</small><b>{count(bundle?.listening?.items.length)}</b></div>
                </>
              )}
              <div className="prep-stat wide"><small>Bài học</small><p>{bundle ? bundle.story.lesson || "—" : "…"}</p></div>
            </div>
          </section>
          <section className="prep-group" aria-label="Cảnh trong truyện">
            <div className="sec-h"><span>Cảnh trong truyện</span><span className="pill ai">{bundle ? `${scenes.length} cảnh` : "…"}</span></div>
            <div className="prep-scenes">
              {scenes.map((s, i) => {
                const flagged = m?.issues?.some(issue => issue.sceneIndex === (mediaScenes[i]?.sceneIndex ?? i));
                const done = !!m && mediaIsGenerating(m) && sceneMediaReady(mediaScenes[i]);
                return (
                  <button key={mediaScenes[i]?.sceneId??i} className={`prep-scene${sceneIndex === i ? " on" : ""}`} aria-pressed={sceneIndex === i} aria-label={`Cảnh ${i + 1}${flagged ? ", cần kiểm tra" : done ? ", đã xong" : ""}`} onClick={() => { setActive(i); setView('media'); }}>
                    <span className="num">{i + 1}</span>
                    <span className="txt">{s}</span>
                    {flagged ? <CircleAlert className="flag" aria-hidden="true" /> : done && <Check className="done" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </section>
      </AsidePane>
    </>
  );
}
