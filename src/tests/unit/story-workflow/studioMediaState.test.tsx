import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { audioBranchDisplay, completionState, listeningProgressRows, mediaPackageDisplay, mediaSceneList, sceneMediaReady } from '@/app/features/story-workflow/studioMediaState';
import { mediaNeedsPolling } from '@/app/features/story-workflow/mediaPackage';
import { keepMediaUrls, loadStudioMediaPreview, mediaPreviewMatches } from '@/app/features/story-workflow/useStudioMediaPreview';
import { aiStoryCreationService as api } from '@/app/services/aiStoryCreationService';
import type { ApiResponse } from '@/app/types/auth';
import { transientPollingFailure } from '@/app/features/story-workflow/useStoryProgressPolling';
import StudioScenePreview from '@/app/features/studio/StudioScenePreview';
import type { MediaBranchProgress, MediaProgressDto, StoryMediaPackage } from '@/app/types/aiStory';

const branch = (b:Partial<MediaBranchProgress>={}) => ({status:'Preparing',requiredCount:5,readyCount:0,errorCode:null,nextRetryAt:null,queuedCount:0,runningCount:0,failedCount:0,...b});
const progress = (p:Partial<MediaProgressDto>={}) => ({storyId:47,approvedStoryVersionId:94,packageRevision:1,jobStatus:'Processing',isGenerated:false,isReady:false,isConfirmed:false,isAwaitingConfirmation:false,errorCode:null,sceneCount:5,readyAudio:0,audio:branch(),...p} as MediaProgressDto);
const pack = (p:Partial<StoryMediaPackage>={}) => ({storyId:47,storyVersionId:94,packageRevision:1,scenes:[],isGenerated:true,isAwaitingConfirmation:true,isConfirmed:false,isReady:false,...p} as StoryMediaPackage);

describe('Studio media state from real backend contract',()=>{
  afterEach(()=>vi.restoreAllMocks());
  it('does not call an unfinished package awaiting confirmation',()=>{
    expect(mediaPackageDisplay(null).kind).toBe('preparing');
    expect(mediaPackageDisplay(progress()).kind).toBe('processing');
    expect(mediaPackageDisplay(progress({readyIllustrations:10,requiredIllustrations:10})).label).not.toContain('xác nhận');
    expect(completionState(pack(),progress()).canConfirm).toBe(false);
  });
  it('shows unknown, queued, processing and partial narration counts',()=>{
    expect(audioBranchDisplay(null)).toMatchObject({done:false,label:'Đang chuẩn bị giọng đọc'});
    expect(audioBranchDisplay(progress({audio:branch({requiredCount:0})})).detail).toBe('Chưa xác định số đoạn');
    expect(audioBranchDisplay(progress({audio:branch({status:'Pending'})}))).toMatchObject({detail:'0/5 đoạn',label:'Giọng đọc đang chờ xử lý'});
    expect(audioBranchDisplay(progress({audio:branch({status:'Processing',readyCount:2})}))).toMatchObject({done:false,detail:'2/5 đoạn',label:'Đang tạo giọng đọc'});
  });
  it('counts interaction pictures and audio apart from the story, and hides them when there are none',()=>{
    expect(listeningProgressRows(null)).toEqual([]);
    expect(listeningProgressRows(progress({listening:{requiredImages:0,readyImages:0,requiredAudio:0,readyAudio:0}}))).toEqual([]);
    const rows=listeningProgressRows(progress({readyIllustrations:7,requiredIllustrations:7,listening:{requiredImages:3,readyImages:2,requiredAudio:46,readyAudio:46}}));
    expect(rows.map(r=>[r.label,r.ready,r.required,r.done])).toEqual([['Ảnh tương tác',2,3,false],['Âm thanh tương tác',46,46,true]]);
  });
  it('matches story 47 failed audio without offering confirmation',()=>{
    const p=progress({jobStatus:'Failed',errorCode:'MEDIA_PROVIDER_TIMEOUT',audio:branch({status:'Failed',errorCode:'MEDIA_PROVIDER_TIMEOUT'})});
    expect(mediaPackageDisplay(p).kind).toBe('failed');
    expect(audioBranchDisplay(p)).toMatchObject({done:false,detail:'0/5 đoạn',errorCode:'MEDIA_PROVIDER_TIMEOUT'});
    expect(mediaNeedsPolling(p)).toBe(false);
    expect(completionState(pack(),p).canConfirm).toBe(false);
  });
  it('keeps tracking deferred retries and displays retry time',()=>{
    const nextRetryAt='2026-11-04T12:00:00Z';
    const p=progress({errorCode:'GEMINI_TTS_HTTP_429',audio:branch({status:'Pending',errorCode:'GEMINI_TTS_HTTP_429',nextRetryAt})});
    expect(mediaPackageDisplay(p).kind).toBe('retry');
    expect(audioBranchDisplay(p).nextRetryAt).toBe(nextRetryAt);
    expect(mediaNeedsPolling(p)).toBe(true);
    for(const status of [0,408,429,500,503])expect(transientPollingFailure(status)).toBe(true);
    expect(transientPollingFailure(403)).toBe(false);
  });
  it('keeps every scene selectable from progress while the preview package is unavailable', () => {
    const issues = [0, 3].map(sceneIndex => ({
      sceneId: sceneIndex + 50, sceneIndex, assetId: sceneIndex + 150, type: 'Illustration', targetId: 4,
      itemNumber: 2, status: 'Pending', errorCode: 'MEDIA_PROVIDER_RATE_LIMIT', attemptCount: 1, nextRetryAt: null,
    }));
    const p = progress({ sceneCount: 4, requiredIllustrations: 11, readyIllustrations: 9, issues });
    expect(mediaSceneList([], p).map(scene => [scene.index, scene.flagged])).toEqual([[0, true], [1, false], [2, false], [3, true]]);

    const actual = Array.from({ length: 4 }, (_, sceneIndex) => ({
      sceneId: sceneIndex + 50, sceneIndex, text: `Nội dung ${sceneIndex + 1}`, illustrations: [],
    }));
    expect(mediaSceneList(actual, p)[3]).toEqual({ id: 53, index: 3, text: 'Nội dung 4', flagged: true });
  });
  it('marks narration ready while supporting media can still be incomplete',()=>{
    const p=progress({audio:branch({readyCount:5,status:'Processing'})});
    expect(audioBranchDisplay(p).done).toBe(true);
    expect(mediaPackageDisplay(p).kind).toBe('processing');
    expect(completionState(pack(),p).canConfirm).toBe(false);
  });
  it('only enables confirmation for matching and complete progress/package snapshots',()=>{
    const p=progress({isGenerated:true,isAwaitingConfirmation:true,jobStatus:'Completed'});
    expect(completionState(pack(),p)).toEqual({ready:false,canConfirm:true});
    expect(mediaNeedsPolling(p)).toBe(false);
    for(const wrong of [pack({storyId:48}),pack({storyVersionId:95}),pack({packageRevision:2})]) {
      expect(completionState(wrong,p)).toEqual({ready:false,canConfirm:false});
      expect(mediaPreviewMatches(wrong,47,94,1)).toBe(false);
    }
    expect(completionState(pack(),{...p,isAwaitingConfirmation:false}).canConfirm).toBe(false);
    expect(completionState(pack({isConfirmed:true,isReady:true}),p).ready).toBe(false);
    const ready={...p,isConfirmed:true,isReady:true,isAwaitingConfirmation:false};
    expect(completionState(pack({isConfirmed:true,isReady:true}),ready).ready).toBe(true);
    expect(mediaPackageDisplay(ready).kind).toBe('ready');
  });
  it('renders playable audio and distinguishes missing URLs from unfinished audio',()=>{
    const scene={sceneId:36,sceneIndex:0,text:'Truyện',illustrations:[],audio:[{segmentId:34,segmentOrder:0,text:'Lời kể',assetId:173,status:'Ready',url:'https://media.test/narration.wav',wordTimings:null}]};
    const html=renderToStaticMarkup(<StudioScenePreview scene={scene} text="Truyện" loading={false} onReload={()=>{}}/>);
    expect(html).toContain('<audio');expect(html).toContain('narration.wav');
    const missing=renderToStaticMarkup(<StudioScenePreview scene={{...scene,audio:[{...scene.audio[0],url:null}]}} text="Truyện" loading={false} onReload={()=>{}}/>);
    expect(missing).toContain('chưa có URL nghe');expect(missing).not.toContain('<audio');
    const queued=renderToStaticMarkup(<StudioScenePreview scene={{...scene,audio:[{...scene.audio[0],status:'Queued',url:null}]}} text="Truyện" loading={false} onReload={()=>{}}/>);
    expect(queued).toContain('chưa sẵn sàng');
    expect(queued).not.toContain('chưa có URL nghe');
  });
  it('keeps playing URLs while other items finish, and renews them only for new files or old links',()=>{
    const build=(sign:string,secondImage:number|null)=>pack({scenes:[{sceneId:36,sceneIndex:0,
      illustrations:[{beatId:1,beatOrder:0,startOffset:0,endOffset:1,visualFocus:'',assetId:7,status:'Ready',url:`https://m.test/7?${sign}`}],
      audio:[{segmentId:34,segmentOrder:0,text:'Lời',assetId:8,status:'Ready',url:`https://m.test/8?${sign}`,wordTimings:null}]},
      {sceneId:37,sceneIndex:1,illustrations:[{beatId:2,beatOrder:0,startOffset:0,endOffset:1,visualFocus:'',assetId:secondImage,
        status:secondImage?'Ready':'Queued',url:secondImage?`https://m.test/${secondImage}?${sign}`:null}],audio:[]}]});
    const urls=(p:StoryMediaPackage)=>p.scenes.flatMap(s=>[...s.illustrations,...(s.audio??[])].map(x=>x.url));
    const known=new Map();
    const first=keepMediaUrls(build('a',null),known,1000);
    expect(urls(first.pack)).toEqual(['https://m.test/7?a','https://m.test/8?a',null]);
    expect(first.pack.scenes.map(sceneMediaReady)).toEqual([true,false]);
    const second=keepMediaUrls(build('b',9),known,61_000);
    expect(urls(second.pack)).toEqual(['https://m.test/7?a','https://m.test/8?a','https://m.test/9?b']);
    expect(second.at).toBe(1000);
    const later=keepMediaUrls(build('c',9),known,1000+5*60_000);
    expect(urls(later.pack)).toEqual(['https://m.test/7?c','https://m.test/8?c','https://m.test/9?b']);
  });
  it('does not mark a scene done while anything in it is unfinished or missing a URL',()=>{
    const image={beatId:1,beatOrder:0,startOffset:0,endOffset:1,visualFocus:'',assetId:7,status:'Ready',url:'https://m.test/7'};
    const audio={segmentId:34,segmentOrder:0,text:'Lời',assetId:8,status:'Ready',url:'https://m.test/8',wordTimings:null};
    const scene={sceneId:36,sceneIndex:0,illustrations:[image],audio:[audio]};
    expect(sceneMediaReady(scene)).toBe(true);
    expect(sceneMediaReady(undefined)).toBe(false);
    expect(sceneMediaReady({...scene,audio:[]})).toBe(false);
    expect(sceneMediaReady({...scene,audio:[{...audio,status:'Processing',url:null}]})).toBe(false);
    expect(sceneMediaReady({...scene,illustrations:[image,{...image,beatId:2,url:null}]})).toBe(false);
  });
  it('ignores late package responses after changing story or cancelling a request',async()=>{
    let finish!:(response:ApiResponse<StoryMediaPackage>)=>void;
    const get=vi.spyOn(api,'getMediaPackage').mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
    const old=new AbortController();
    const request=loadStudioMediaPreview(47,94,1,old.signal);
    old.abort();
    get.mockResolvedValueOnce({success:true,message:'',data:pack({storyId:48,storyVersionId:95})});
    expect((await loadStudioMediaPreview(48,95,1,new AbortController().signal))?.pack?.storyId).toBe(48);
    finish({success:true,message:'',data:pack()});
    expect(await request).toBeNull();
  });
  it('offers narration preview only for eligible audio and restores the current revision candidate',()=>{
    const audio={segmentId:34,segmentOrder:1,text:'Lời kể',assetId:173,status:'Ready',url:'https://media.test/narration.wav',wordTimings:null};
    const scene={sceneId:36,sceneIndex:0,illustrations:[],audio:[audio]};
    const actions={busy:false,locked:false,replacements:[],regenerate:vi.fn(),keepCurrent:vi.fn()};
    const render=(props:Partial<typeof audio> & {canPreviewNarration?:boolean;isNarrationPreview?:boolean}, applied=false)=>
      renderToStaticMarkup(<StudioScenePreview scene={{...scene,audio:[{...audio,...props}]}} text="Truyện" loading={false} onReload={()=>{}}
        actions={{...actions,replacements:applied?[{candidateAssetId:173,previousAssetId:172,type:'TtsAudio',targetId:34,status:'Applied'}]:[]}}/>);

    expect(render({})).not.toContain('Thử giọng kể diễn cảm');
    expect(render({canPreviewNarration:true})).toContain('Thử giọng kể diễn cảm');
    expect(render({isNarrationPreview:true})).not.toContain('Khôi phục giọng cũ');
    expect(render({isNarrationPreview:true},true)).toContain('Khôi phục giọng cũ');
  });
  it('does not turn a package fetch error into generation failure or accept stale snapshots',async()=>{
    const get=vi.spyOn(api,'getMediaPackage').mockResolvedValueOnce({success:false,status:503,message:'Tạm mất kết nối',data:null});
    expect(await loadStudioMediaPreview(47,94,1,new AbortController().signal)).toEqual({pack:null,error:'Tạm mất kết nối'});
    get.mockResolvedValueOnce({success:true,message:'',data:pack({packageRevision:2})});
    const stale=await loadStudioMediaPreview(47,94,1,new AbortController().signal);
    expect(stale?.pack).toBeNull();expect(stale?.error).toContain('chưa khớp phiên bản');
  });
});
