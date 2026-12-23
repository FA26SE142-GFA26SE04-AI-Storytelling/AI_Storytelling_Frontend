'use client';
import { useState } from 'react';
import { AuthedImage } from '@/app/components/AuthedMedia';
import type { ReadingScene } from '@/app/types/childReading';
import KidNarrator from './KidNarrator';
import { pageAt, pictureParts, scenePictures } from './scenePictures';

/** Kể lại lần lượt các trang bé xin sau khi truyện đã hết: không mở lần đọc mới, không ghi thêm vào lịch sử đọc. */
export default function KidTaleReplay({ scenes, pages, onDone }: { scenes: ReadingScene[]; pages: number[]; onDone: () => void }) {
  const [at, setAt] = useState(0);
  const target = pageAt(scenes, pages[at]);
  if (!target) return null;
  const { scene, picture } = target;
  const pictures = scenePictures(scene);
  const next = () => { if (at < pages.length - 1) setAt(at + 1); else onDone(); };

  return <div className="kid-tale-replay" role="group" aria-label={`Đang kể lại đoạn ${pages[at]}`}>
    <AuthedImage src={pictures[picture].url} alt={`Tranh đoạn ${pages[at]}`} />
    <KidNarrator key={at} scene={scene} disabled={false} paused={false} autoStart range={pictureParts(pictures, scene.text)[picture]}
      onListen={async () => true} onEvent={async () => {}} onPartEnd={next} onSceneEnd={next} />
  </div>;
}
