'use client';
import { useEffect, useState } from 'react';
import { Check, Circle, CircleAlert } from 'lucide-react';
import SafeImage from '@/app/components/SafeImage';
import Frog from '@/app/components/brand/Frog';
import '@/app/styles/features/studio/studio.css';
import { parentPackageService, type PackagePreviewMedia, type ParentPackagePreview } from '@/app/services/parentPackageService';

function MediaFile({ storyId, packageId, item, alt }: { storyId: number; packageId: number; item: PackagePreviewMedia; alt: string }) {
  const [media, setMedia] = useState<{ url: string; type: string } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!item.previewUrl) return;
    const controller = new AbortController();
    let url: string | null = null;
    void parentPackageService.asset(storyId, packageId, item.assetId, controller.signal).then((result) => {
      if (result.success && result.data) {
        if (controller.signal.aborted) URL.revokeObjectURL(result.data.url);
        else { url = result.data.url; setMedia(result.data); }
      } else if (!controller.signal.aborted) setFailed(true);
    });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [storyId, packageId, item.assetId, item.previewUrl]);
  if (failed) return <p className="fp-media-state">Chưa tải được tệp. Đóng rồi mở lại xem trước để thử lại.</p>;
  if (!media) return <p className="fp-media-state">Đang tải tệp…</p>;
  return media.type.startsWith('audio') ? <audio controls preload="none" src={media.url} aria-label={alt} /> : <SafeImage src={media.url} alt={alt} />;
}

export function PackageMediaItem({ storyId, packageId, item, label, running }: { storyId: number; packageId: number; item: PackagePreviewMedia; label: string; running: boolean }) {
  const ready = item.status === 'Ready' && !!item.previewUrl;
  return <div className="fp-media-item">
    <b>{label}{item.order ? ` ${item.order}` : ''}</b>
    {item.excerpt && <p className="fp-media-quote">{item.excerpt}</p>}
    {ready ? <MediaFile storyId={storyId} packageId={packageId} item={item} alt={`${label}${item.order ? ` ${item.order}` : ''} cho ${item.excerpt ?? 'truyện'}`} />
      : <p className="fp-media-state">{item.status === 'Failed' || item.status === 'ManualReview'
        ? running ? 'Chưa tạo được, hệ thống đang thử lại.' : 'Chưa tạo được. Quay lại gói và bấm Thử lại.'
        : item.status === 'Processing' ? 'AI đang tạo…' : 'Đang chờ tạo…'}</p>}
  </div>;
}

/** Tải tệp xem trước của gói (cần token) thành blob URL; trả null khi chưa sẵn sàng. */
function useAssetUrl(storyId: number, packageId: number, item: PackagePreviewMedia | undefined) {
  const [state, setState] = useState<{ assetId: number; url: string; type: string } | null>(null);
  const [failedId, setFailedId] = useState<number | null>(null);
  const assetId = item?.assetId;
  const ready = !!item && item.status === 'Ready' && !!item.previewUrl;
  useEffect(() => {
    if (!ready || assetId === undefined) return;
    const controller = new AbortController();
    let url: string | null = null;
    void parentPackageService.asset(storyId, packageId, assetId, controller.signal).then((result) => {
      if (controller.signal.aborted) { if (result.data) URL.revokeObjectURL(result.data.url); return; }
      if (result.success && result.data) { url = result.data.url; setState({ assetId, ...result.data }); } else setFailedId(assetId);
    });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [storyId, packageId, assetId, ready]);
  return { media: state && state.assetId === assetId ? state : null, failed: failedId !== null && failedId === assetId };
}

function SceneImage({ storyId, packageId, item, alt, waiting }: { storyId: number; packageId: number; item: PackagePreviewMedia | undefined; alt: string; waiting: boolean }) {
  const { media, failed } = useAssetUrl(storyId, packageId, item);
  const stopped = item?.status === 'Failed' || item?.status === 'ManualReview';
  return <div className="studio-media-frame">
    {media ? <SafeImage src={media.url} alt={alt} className="studio-media-image" />
      : failed ? <p className="studio-media-placeholder" role="alert">Chưa tải được tranh. Bấm làm mới để thử lại.</p>
      : stopped ? <div className="studio-media-wait" role="alert"><Frog size={132} mood="think" /><b className="display">Chưa vẽ được tranh này</b><p className="notice err" data-inline-notice>{waiting ? 'Hệ thống đang thử lại.' : 'Quay lại gói và bấm Thử lại.'}</p></div>
      : waiting ? <div className="studio-media-wait" role="status" aria-label="Đang vẽ tranh"><Frog size={132} mood="think" /><b className="display">{item?.status === 'Ready' ? 'Đang tải tranh…' : 'Đang vẽ tranh…'}</b></div>
      : <p className="studio-media-placeholder" role="status">Chưa có tranh cho cảnh này.</p>}
  </div>;
}

function SceneAudio({ storyId, packageId, item, alt, waiting }: { storyId: number; packageId: number; item: PackagePreviewMedia; alt: string; waiting: boolean }) {
  const { media, failed } = useAssetUrl(storyId, packageId, item);
  if (media) return <audio controls preload="none" src={media.url} aria-label={alt} />;
  if (failed) return <p className="notice err" role="alert">Chưa tải được giọng đọc. Bấm làm mới để thử lại.</p>;
  if (item.status === 'Failed' || item.status === 'ManualReview') return <p className="notice err" data-inline-notice role="alert">Chưa tạo được giọng đọc đoạn này.</p>;
  return waiting ? <div className="studio-audio-wait" role="status" aria-label="Đang tạo giọng đọc"><Frog size={48} mood="think" /><b>Đang tạo giọng đọc…</b></div> : <p className="sub">Đoạn giọng đọc này chưa sẵn sàng.</p>;
}

/** Các phần của gói theo thứ tự hiện ở cột tiến độ (khoá theo `componentStatus` của Backend). */
const PROGRESS_PARTS: { key: string; label: string }[] = [
  { key: 'check', label: 'Kiểm tra an toàn' }, { key: 'vocabulary', label: 'Từ vựng' }, { key: 'quiz', label: 'Câu đố' },
  { key: 'listening', label: 'Tương tác lúc nghe' }, { key: 'media', label: 'Tranh và giọng đọc' },
];

/** Tranh, lời truyện và giọng đọc theo từng cảnh, cùng kiểu với màn "Tranh & giọng đọc" của Studio. */
export default function PackageMediaPreview({ data, storyId, packageId }: { data: ParentPackagePreview; storyId: number; packageId: number }) {
  const [active, setActive] = useState(0);
  const items = data.media ?? [];
  const running = ['PendingCheck', 'Checking', 'Generating'].includes(data.package.status);
  const hasScenes = (data.scenes ?? []).length > 0;
  // Gói chưa trả danh sách cảnh: tách lời truyện theo đoạn, ghép tranh và giọng đọc theo thứ tự.
  const paragraphs = (data.content ?? '').split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean);
  const scenes = hasScenes ? (data.scenes ?? []).slice().sort((a, b) => a.sceneIndex - b.sceneIndex) : paragraphs.map((text, sceneIndex) => ({ sceneIndex, text }));
  const byOrder = (a: PackagePreviewMedia, b: PackagePreviewMedia) => (a.order ?? 0) - (b.order ?? 0) || a.assetId - b.assetId;
  const unowned = (item: PackagePreviewMedia) => item.storyVocabularyId == null && item.listeningInteractionId == null && item.listeningInteractionOptionId == null;
  const looseImages = hasScenes ? [] : items.filter((item) => item.type === 'Illustration' && unowned(item)).sort(byOrder);
  const looseVoices = hasScenes ? [] : items.filter((item) => item.type === 'TtsAudio' && unowned(item)).sort(byOrder);
  // Âm thanh/tranh đã gắn với từ vựng hoặc tương tác nghe được hiện ngay dưới mục đó (xem FamilyPackages), không lặp lại ở đây.
  const supplement = items.filter((item) => (hasScenes ? item.sceneIndex == null || !['Illustration', 'TtsAudio'].includes(item.type) : !['Illustration', 'TtsAudio'].includes(item.type)) && unowned(item));
  const imageCount = items.filter((item) => item.type === 'Illustration' && item.status === 'Ready').length;
  const voiceCount = items.filter((item) => item.type === 'TtsAudio' && item.status === 'Ready').length;
  const scene = scenes[Math.min(active, Math.max(0, scenes.length - 1))];
  const sceneItems = scene && hasScenes ? items.filter((item) => item.sceneIndex === scene.sceneIndex) : [];
  const images = !scene ? [] : hasScenes ? sceneItems.filter((item) => item.type === 'Illustration').sort(byOrder) : looseImages.slice(scene.sceneIndex, scene.sceneIndex + 1);
  const narration = !scene ? [] : hasScenes ? sceneItems.filter((item) => item.type === 'TtsAudio').sort(byOrder) : looseVoices.slice(scene.sceneIndex, scene.sceneIndex + 1);
  const [picked, setPicked] = useState(0);
  const image = images[Math.min(picked, Math.max(0, images.length - 1))];
  return <section className="fp-story-media" aria-label="Tranh và giọng đọc theo cảnh">
    <div className="fp-media-summary" role="status">
      {data.package.components.images && <span>Tranh AI đã tạo: <b>{imageCount}</b></span>}
      {data.package.components.narration && <span>Đoạn đọc đã tạo: <b>{voiceCount}</b></span>}
      <span>{running ? 'Hệ thống đang tạo học liệu, tranh nào xong sẽ hiện ngay.' : data.package.status === 'Failed' ? 'Có phần chưa tạo xong. Bạn có thể xem phần đã có và thử lại phần lỗi.' : 'Bấm từng cảnh để xem tranh, đọc lời truyện và nghe giọng đọc.'}</span>
    </div>
    {scenes.length === 0 ? <div className="fp-scene"><b>Đang chuẩn bị các cảnh truyện</b>{data.content.split(/\n\s*\n/).map((text, index) => <p key={index}>{text}</p>)}</div> : <div className="fp-media-layout">
      <div className="fp-media-main">
        {scene && <div className="studio-scene" key={scene.sceneIndex}>
          {data.package.components.images && <div className="art studio-media-art">
            <SceneImage storyId={storyId} packageId={packageId} item={image} alt={`Tranh cảnh ${scene.sceneIndex + 1}`} waiting={running || image?.status === 'Ready'} />
          </div>}
          <div className="studio-scene-side">
            <div className="studio-media-text">{scene.text}</div>
            <div className="studio-scene-controls">
              {images.length > 1 && <div className="row" aria-label="Chọn tranh trong cảnh">{images.map((it, index) => <button className="btn btn-s" key={it.assetId} aria-pressed={index === picked} onClick={() => setPicked(index)}>Tranh {index + 1}</button>)}</div>}
              {data.package.components.narration && (narration.length
                ? narration.map((it, index) => <div className="row studio-audio-row" key={it.assetId}><SceneAudio storyId={storyId} packageId={packageId} item={it} alt={`Nghe cảnh ${scene.sceneIndex + 1}, đoạn ${index + 1}`} waiting={running} /></div>)
                : running ? <div className="studio-audio-wait" role="status" aria-label="Đang tạo giọng đọc"><Frog size={48} mood="think" /><b>Đang tạo giọng đọc…</b></div> : <p className="sub">Chưa có giọng đọc cho cảnh này.</p>)}
            </div>
          </div>
        </div>}
      </div>
      <aside className="fp-media-aside" aria-label="Chuẩn bị cho bé">
        <section className="prep-group" aria-label="Tiến độ">
          <div className="sec-h"><span>Tiến độ</span></div>
          <div className="prep-list">
            {PROGRESS_PARTS.filter((g) => data.package.componentStatus?.[g.key] && data.package.componentStatus[g.key] !== 'NotRequested').map((g) => {
              const st = data.package.componentStatus[g.key];
              const done = st === 'Completed';
              const detail = g.key === 'media' ? `${imageCount}/${scenes.length}` : '';
              return <div className="ck" key={g.key}><span className={`st ${done ? 'ok' : 'warn'}`}>{done ? <Check /> : st === 'Failed' ? <CircleAlert /> : <Circle />}</span>{g.label}<small>{st === 'Failed' ? 'lỗi' : detail}</small></div>;
            })}
          </div>
        </section>
        <section className="prep-group" aria-label="Nội dung">
          <div className="sec-h"><span>Nội dung</span></div>
          <div className="prep-stats">
            <div className="prep-stat"><small>Từ vựng</small><b>{data.package.vocabularyCount ?? 0}</b></div>
            <div className="prep-stat"><small>Câu hỏi</small><b>{data.package.quizCount ?? 0}</b></div>
            <div className="prep-stat"><small>Tương tác lúc nghe</small><b>{data.package.listeningCount ?? 0}</b></div>
          </div>
        </section>
        <section className="prep-group" aria-label="Cảnh trong truyện">
          <div className="sec-h"><span>Cảnh trong truyện</span><span className="pill ai">{scenes.length} cảnh</span></div>
          <div className="prep-scenes">
            {scenes.map((sc, i) => <button key={sc.sceneIndex} type="button" className={`prep-scene${scene?.sceneIndex === sc.sceneIndex ? ' on' : ''}`} aria-pressed={scene?.sceneIndex === sc.sceneIndex} aria-label={`Cảnh ${i + 1}`} onClick={() => { setActive(i); setPicked(0); }}>
              <span className="num">{i + 1}</span><span className="txt">{sc.text}</span>
            </button>)}
          </div>
        </section>
      </aside>
    </div>}
    {supplement.length > 0 && <section className="fp-scene"><h4>Âm thanh và tranh bổ sung</h4><div className="fp-scene-assets">
      {supplement.map((item) => <PackageMediaItem key={item.assetId} storyId={storyId} packageId={packageId} item={item}
        label={item.type === 'Illustration' ? 'Tranh AI' : item.type === 'TtsAudio' ? 'Giọng đọc'
          : item.type === 'VocabularyAudio' ? 'Phát âm từ vựng'
          : item.type === 'ListeningAudio' ? 'Âm thanh tương tác khi nghe'
          : item.type.includes('Image') ? 'Tranh tương tác' : 'Âm thanh học liệu'} running={running} />)}
    </div></section>}
  </section>;
}

const AUDIO_PART_LABEL: Record<string, string> = {
  prompt: 'Đọc câu hỏi', wait: 'Chờ bé trả lời', match: 'Khi bé trả lời đúng', noMatch: 'Khi bé trả lời chưa đúng',
  hint: 'Gợi ý', text: 'Đọc lựa chọn', feedback: 'Phản hồi cho lựa chọn',
};
export const audioPartLabel = (item: PackagePreviewMedia) => item.type === 'VocabularyAudio' ? 'Phát âm từ' : (item.audioPartKey && AUDIO_PART_LABEL[item.audioPartKey]) || (item.type.includes('Image') ? 'Tranh tương tác' : 'Âm thanh');
