'use client';
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { ArrowRight, Check, X } from 'lucide-react';
import SafeImage from '@/app/components/SafeImage';
import { shake } from '@/app/lib/motion';
import type { ListeningHotspot } from '@/app/types/childReading';
import Spoken from './Spoken';
import { Listen, ScenePicture } from './parts';
import { pointIn, questionClip, type BodyEntry, type BodyProps } from './kit';
import { WORLD } from './worlds';

const pct = (v: number) => `${v * 100}%`;

/**
 * Tranh hiện trọn (không cắt, giữ tỉ lệ). Lớp phủ (chỗ chạm, khung vật đúng) nằm trong một khung đo đúng bằng ảnh đang hiện,
 * nên toạ độ 0–1 trùng toạ độ ảnh của Backend (HotspotBox: x, y là góc trên trái, w, h là bề rộng/cao, đều tính theo ảnh).
 */
function HotspotPicture({ src, alt, box, onTap, lens, onBroken, children }: { src?: string | null; alt: string; box?: ListeningHotspot | null; onTap?: (e: MouseEvent<HTMLImageElement>) => void; lens?: boolean; onBroken?: () => void; children?: ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [canHover, setCanHover] = useState(false);
  const [lensAt, setLensAt] = useState<{ x: number; y: number; fx: number; fy: number; img: string } | null>(null);
  useEffect(() => {
    setCanHover(window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  }, []);
  useEffect(() => {
    const el = wrap.current?.querySelector('img');
    if (!el) return;
    const measure = () => setFrame({ left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight });
    measure();
    el.addEventListener('load', measure);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(el);
    return () => { el.removeEventListener('load', measure); ro?.disconnect(); };
  }, []);
  const showLens = !!(lens && canHover);
  const moveLens = showLens ? (e: MouseEvent<HTMLImageElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setLensAt({ x, y, fx: x / rect.width, fy: y / rect.height, img: e.currentTarget.currentSrc || e.currentTarget.src });
  } : undefined;
  return <div className="kid-search" ref={wrap}>
    <SafeImage src={src} alt={alt} draggable={false} onClick={onTap} onMouseMove={moveLens} onMouseLeave={showLens ? () => setLensAt(null) : undefined} data-tappable={!!onTap || undefined} onError={onBroken} />
    {frame && <div className="kid-search-frame" style={frame}>
      {box && <span className="kid-search-box" aria-hidden="true" style={{ left: pct(box.x), top: pct(box.y), width: pct(box.w), height: pct(box.h) }} />}
      {showLens && lensAt?.img && <span className="kid-lens" aria-hidden="true" style={{
        left: lensAt.x,
        top: lensAt.y,
        backgroundImage: `url("${lensAt.img}")`,
        backgroundSize: `${frame.width * 2}px ${frame.height * 2}px`,
        backgroundPosition: `${65 - lensAt.fx * frame.width * 2}px ${65 - lensAt.fy * frame.height * 2}px`,
      }} />}
      {children}
    </div>}
  </div>;
}

/**
 * Tìm chi tiết trong tranh: chạm vào vật, gửi x, y; đúng thì chỗ chạm sáng lên, hết lượt thì khung vật đúng nhấp nháy.
 * Tranh không có hoặc không tải được thì không thể tìm: ếch nói một câu rồi cho đọc tiếp (không gửi câu trả lời).
 */
function PictureSearchBody({ kit }: BodyProps) {
  const { q } = kit;
  const world = WORLD[q.type];
  const [tap, setTap] = useState<{ x: number; y: number; state: 'wait' | 'ok' | 'hint' } | null>(null);
  const [reveal, setReveal] = useState<ListeningHotspot | null>(null);
  const [done, setDone] = useState(false);
  const [broken, setBroken] = useState(!q.searchImageUrl);
  useEffect(() => {
    if (!broken) return;
    kit.say('Tranh chưa hiện được rồi. Mình đọc tiếp truyện nhé!', 'info');
    kit.finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ báo một lần khi tranh hỏng
  }, [broken]);
  const touch = async (e: MouseEvent<HTMLImageElement>) => {
    if (done || kit.busy) return;
    const p = pointIn(e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY);
    const frame = e.currentTarget.parentElement;
    setTap({ ...p, state: 'wait' });
    const r = await kit.submit(p);
    if (!r) { setTap(null); return; }
    setTap({ ...p, state: r.matched ? 'ok' : 'hint' });
    if (r.canRetry) { shake(frame); return; }
    if (!r.matched && r.revealHotspot) setReveal(r.revealHotspot);
    setDone(true); kit.finish();
  };
  return <div className="kid-stage-pic is-search">
    <HotspotPicture src={q.searchImageUrl} alt="Tranh để bé tìm" box={reveal} lens={world === 'case' && !broken} onBroken={() => setBroken(true)} onTap={done || broken ? undefined : e => void touch(e)}>
      {tap && <span className="kid-search-tap" data-state={tap.state} aria-hidden="true" style={{ left: pct(tap.x), top: pct(tap.y) }} />}
    </HotspotPicture>
  </div>;
}

/**
 * Phân biệt đúng sai: 2 câu, mỗi lần một câu, bé chạm ✓ hoặc ✗. Chưa đúng thì gợi ý và chọn lại 1 lần;
 * hết lượt thì Backend nói đáp án và (nếu có) chỉ vào chi tiết trong tranh. Xong cả 2 câu (completed) thì đọc tiếp.
 */
function TrueFalseBody({ kit }: BodyProps) {
  const { q } = kit;
  const list = q.statements ?? [];
  const [at, setAt] = useState(0);
  const [settled, setSettled] = useState(false);
  const [picked, setPicked] = useState<{ truth: boolean; ok: boolean } | null>(null);
  const [reveal, setReveal] = useState<{ src: string | null; box: ListeningHotspot } | null>(null);
  const [done, setDone] = useState(false);
  const st = list[at];
  if (!st) return null;

  const answer = async (truth: boolean, el: HTMLElement) => {
    setPicked({ truth, ok: false });
    // Mở lại giữa chừng: câu này đã xong ở lần trước nên Backend trả 400 → sang câu sau, không báo lỗi.
    const r = await kit.submit({ optionId: st.id, truth }, { onInvalid: () => at < list.length - 1 ? next() : (setDone(true), kit.finish()) });
    if (!r) { setPicked(null); return; }
    if (r.canRetry) { shake(el); setPicked(null); return; }
    setPicked({ truth, ok: r.matched === true });
    if (r.revealHotspot) setReveal({ src: r.revealImageUrl ?? null, box: r.revealHotspot });
    if (r.completed || at >= list.length - 1) { setDone(true); kit.finish(); } else setSettled(true);
  };
  const next = () => {
    const n = list[at + 1];
    setAt(at + 1); setSettled(false); setPicked(null); setReveal(null);
    void kit.play([{ url: n.audioUrl, id: n.id, text: n.text }]);
  };
  const locked = kit.busy || settled || done;
  const truthButton = (truth: boolean) => <button type="button" className={`kid-truth ${truth ? 'is-yes' : 'is-no'}`} aria-label={truth ? 'Đúng' : 'Chưa đúng'} title={truth ? 'Đúng' : 'Chưa đúng'}
    data-state={picked?.truth === truth ? (picked.ok ? 'ok' : 'picked') : undefined} disabled={locked} onClick={e => void answer(truth, e.currentTarget)}>
    {truth ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
  </button>;

  return <>
    {reveal
      ? <div className="kid-stage-pic is-search"><HotspotPicture src={reveal.src ?? kit.sceneImageUrl} alt="Chi tiết trong tranh" box={reveal.box} /></div>
      : <ScenePicture kit={kit} />}
    <div className="kid-stage-card kid-statement">
      {list.length > 1 && <span className="kid-step-dots" aria-label={`Câu ${at + 1} trên ${list.length}`}>{list.map((s, i) => <i key={s.id} data-on={i <= at || undefined} />)}</span>}
      <Spoken kit={kit} id={st.id} text={st.text} className="kid-statement-text" />
      <Listen kit={kit} clip={{ url: st.audioUrl, id: st.id, text: st.text }} label="Nghe câu" />
    </div>
    <div className="kid-actions kid-truths">
      {truthButton(true)}{truthButton(false)}
      {settled && <button type="button" className="kid-btn3d is-gold" onClick={next}><ArrowRight aria-hidden="true" />Câu tiếp</button>}
    </div>
  </>;
}

export const pictureSearch: BodyEntry = { Body: PictureSearchBody };
export const trueFalse: BodyEntry = {
  Body: TrueFalseBody,
  intro: q => [questionClip(q), ...(q.statements?.[0] ? [{ url: q.statements[0].audioUrl, id: q.statements[0].id, text: q.statements[0].text }] : [])],
};
