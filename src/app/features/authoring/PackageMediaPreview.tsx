'use client';
import { useEffect, useState } from 'react';
import SafeImage from '@/app/components/SafeImage';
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

export default function PackageMediaPreview({ data, storyId, packageId }: { data: ParentPackagePreview; storyId: number; packageId: number }) {
  const items = data.media ?? [];
  const running = ['PendingCheck', 'Checking', 'Generating'].includes(data.package.status);
  const scenes = data.scenes ?? [];
  // Âm thanh/tranh đã gắn với từ vựng hoặc tương tác nghe được hiện ngay dưới mục đó (xem FamilyPackages), không lặp lại ở đây.
  const supplement = items.filter((item) => (item.sceneIndex == null || !['Illustration', 'TtsAudio'].includes(item.type)) && item.storyVocabularyId == null && item.listeningInteractionId == null && item.listeningInteractionOptionId == null);
  const imageCount = items.filter((item) => item.type === 'Illustration' && item.status === 'Ready').length;
  const voiceCount = items.filter((item) => item.type === 'TtsAudio' && item.status === 'Ready').length;
  return <section className="fp-story-media" aria-label="Tranh và giọng đọc theo cảnh">
    <p className="sub">Mỗi cảnh bên dưới ghép lời truyện với tranh và giọng đọc tương ứng. Tệp tạo xong sẽ hiện ngay; chưa cần tải ảnh riêng lên.</p>
    <div className="fp-media-summary" role="status">
      {data.package.components.images && <span>Tranh AI đã tạo: <b>{imageCount}</b></span>}
      {data.package.components.narration && <span>Đoạn đọc đã tạo: <b>{voiceCount}</b></span>}
      <span>{running ? 'Hệ thống đang tạo học liệu.' : data.package.status === 'Failed' ? 'Có phần chưa tạo xong. Bạn có thể xem phần đã có và thử lại phần lỗi.' : 'Bạn có thể xem từng cảnh bên dưới.'}</span>
    </div>
    {scenes.length === 0 && <div className="fp-scene"><b>Đang chuẩn bị các cảnh truyện</b>{data.content.split(/\n\s*\n/).map((text, index) => <p key={index}>{text}</p>)}</div>}
    {scenes.map((scene) => {
      const sceneItems = items.filter((item) => item.sceneIndex === scene.sceneIndex);
      const images = sceneItems.filter((item) => item.type === 'Illustration');
      const narration = sceneItems.filter((item) => item.type === 'TtsAudio');
      return <article className="fp-scene" key={scene.sceneIndex}>
        <h4>Cảnh {scene.sceneIndex + 1}</h4>
        <p className="fp-scene-text">{scene.text}</p>
        <div className="fp-scene-parts">
          {data.package.components.images && <section><h5>Tranh AI</h5><div className="fp-scene-assets">
            {images.length ? images.map((item) => <PackageMediaItem key={item.assetId} storyId={storyId} packageId={packageId} item={item} label="Tranh" running={running} />)
              : <p className="fp-media-state">{data.package.status === 'Failed' ? 'Chưa có tranh cho cảnh này. Quay lại gói và bấm Thử lại.' : 'Đang chờ tạo tranh…'}</p>}
          </div></section>}
          {data.package.components.narration && <section><h5>Giọng đọc</h5><div className="fp-scene-assets">
            {narration.length ? narration.map((item) => <PackageMediaItem key={item.assetId} storyId={storyId} packageId={packageId} item={item} label="Đoạn đọc" running={running} />)
              : <p className="fp-media-state">{data.package.status === 'Failed' ? 'Chưa có giọng đọc cho cảnh này. Quay lại gói và bấm Thử lại.' : 'Đang chờ tạo giọng đọc…'}</p>}
          </div></section>}
        </div>
      </article>;
    })}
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
