'use client';
import { useEffect, useState } from 'react';
import { charInSegment, parseWordTimings, wordAt } from '@/app/features/kid/scenePictures';
import type { Clip, ClipId } from './kit';

type Audio = Pick<HTMLAudioElement, 'play' | 'pause' | 'currentTime' | 'duration'> & {
  onended: (() => void) | null; onerror: (() => void) | null; ontimeupdate: (() => void) | null;
};
type Listener = { reading: (id: ClipId | null) => void; word: (w: { id: ClipId; start: number; end: number } | null) => void };

/**
 * Phát lần lượt các đoạn tiếng. Mỗi lần phát mới hoặc stop() thì chuỗi đang chạy tự dừng; close() thì không phát gì nữa
 * (kể cả phản hồi Backend trả về sau khi bé đã bỏ qua). Trình duyệt chặn tự phát thì thôi, bé bấm nút loa.
 */
export class ClipPlayer {
  private run = 0;
  private current: Audio | null = null;
  private complete: ((played: boolean) => void) | null = null;
  closed = false;
  constructor(private on: Listener, private make: (url: string) => Audio = url => new Audio(url) as unknown as Audio) {}

  /** Đang có tiếng phát (kể cả đang chờ trình duyệt bắt đầu). */
  get playing() { return this.current !== null; }

  stop() { this.finish(false); }
  close() { this.closed = true; this.stop(); }

  private releaseAudio(pause = true) {
    const audio = this.current;
    this.current = null;
    if (!audio) return;
    audio.onended = null;
    audio.onerror = null;
    audio.ontimeupdate = null;
    if (pause) audio.pause();
  }

  private finish(played: boolean) {
    this.run++;
    const complete = this.complete;
    this.complete = null;
    this.releaseAudio();
    complete?.(played);
    this.on.reading(null);
    this.on.word(null);
  }

  play(clips: Clip[]): Promise<boolean> {
    this.stop();
    if (this.closed) return Promise.resolve(false);
    const mine = this.run;
    const list = clips.filter(c => !!c.url);
    return new Promise(resolve => {
      this.complete = resolve;
      let played = list.length === 0;
      const next = (i: number) => {
        if (this.closed || mine !== this.run) return;
        this.releaseAudio(false);
        const clip = list[i];
        if (!clip) { this.finish(played); return; }
        const audio = this.make(clip.url!);
        this.current = audio;
        this.on.reading(clip.id ?? null);
        this.on.word(null);
        const text = clip.text ?? '';
        const timings = text ? parseWordTimings(clip.timings ?? null) : [];
        if (text && clip.id != null) audio.ontimeupdate = () => {
          if (mine !== this.run) return;
          const w = wordAt(text, charInSegment(text, timings, audio.currentTime, audio.duration));
          this.on.word(w ? { id: clip.id!, ...w } : null);
        };
        const proceed = () => { if (this.current === audio) next(i + 1); };
        audio.onended = () => {
          if (this.current !== audio) return;
          played = true;
          proceed();
        };
        audio.onerror = proceed;
        void audio.play().catch(() => {
          if (mine === this.run && this.current === audio) this.finish(false);
        });
      };
      next(0);
    });
  }
}

/** ClipPlayer gắn với component: gỡ component thì đóng (dừng mọi tiếng). */
export function useClips() {
  const [reading, setReading] = useState<ClipId | null>(null);
  const [word, setWord] = useState<{ id: ClipId; start: number; end: number } | null>(null);
  const [player] = useState(() => new ClipPlayer({ reading: setReading, word: setWord }));
  useEffect(() => {
    player.closed = false;   // React dev gỡ rồi gắn lại ngay lúc mở
    return () => player.close();
  }, [player]);
  return { player, reading, word };
}
