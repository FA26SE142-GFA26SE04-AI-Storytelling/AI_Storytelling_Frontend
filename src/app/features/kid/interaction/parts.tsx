'use client';
import type { ReactNode } from 'react';
import { Lightbulb, Volume2 } from 'lucide-react';
import { AuthedImage } from '@/app/components/AuthedMedia';
import type { Clip, Kit } from './kit';

/** Tranh của cảnh vừa nghe làm sân khấu (tranh truyện có thể cần token nên dùng AuthedImage). src: tranh riêng của tương tác. */
export function ScenePicture({ kit, src, children }: { kit: Kit; src?: string | null; children?: ReactNode }) {
  const url = src ?? kit.sceneImageUrl;
  if (!url && !children) return null;
  return <div className="kid-stage-pic">
    {url && <AuthedImage src={url} alt="Tranh của đoạn vừa nghe" />}
    {children}
  </div>;
}

/** Nút loa tròn: chỉ nghe lại, không chọn. */
export function Listen({ kit, clip, label, className = 'kid-answer-listen' }: { kit: Kit; clip: Clip; label: string; className?: string }) {
  if (!clip.url) return null;
  return <button type="button" className={className} aria-label={label} title={label} onClick={() => void kit.play([clip])}><Volume2 aria-hidden="true" /></button>;
}

/** Đoạn chữ có các khoảng [start, end) được tô sáng (manh mối, đoạn gốc). */
export function Marked({ text, spans }: { text: string; spans?: { start: number; end: number }[] | null }) {
  const list = (spans ?? []).filter(s => s.end > s.start).sort((a, b) => a.start - b.start);
  const nodes: ReactNode[] = [];
  let at = 0;
  for (const s of list) {
    const start = Math.max(at, Math.min(s.start, text.length)), end = Math.min(s.end, text.length);
    if (end <= start) continue;
    nodes.push(text.slice(at, start), <mark key={start} className="kid-clue">{text.slice(start, end)}</mark>);
    at = end;
  }
  nodes.push(text.slice(at));
  return <p className="kid-passage-text">{nodes}</p>;
}

/** Lời giải thích sau khi trả lời (Backend soạn sẵn), có loa nghe lại. */
export function Explain({ kit, text, audio }: { kit: Kit; text?: string | null; audio?: string | null }) {
  if (!text) return null;
  return <div className="kid-stage-card kid-explain">
    <Lightbulb aria-hidden="true" className="kid-explain-icon" />
    <p>{text}</p>
    <Listen kit={kit} clip={{ url: audio }} label="Nghe giải thích" />
  </div>;
}
