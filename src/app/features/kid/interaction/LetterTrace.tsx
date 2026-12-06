'use client';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Eraser, Hand, Pencil, SkipForward } from 'lucide-react';
import { shake } from '@/app/lib/motion';
import { GLYPH_H, onTrack, strokesFor, traced, type Pt, type Stroke } from './letterStrokes';
import type { Kit } from './kit';

const PAD = 10;
/** Nét vẽ có ít hơn phần này nằm sát nét mẫu thì nhắc "đi theo mũi tên". */
const ON_TRACK = 0.6;
export const RETRY_ARROW = 'Đi theo mũi tên nhé.';

/** Mũi tên chỉ hướng ở đầu nét: tam giác cách điểm đầu 9 đơn vị theo hướng nét. */
function arrowOf(s: Stroke): string {
  const [a] = s, b = s.find(p => Math.hypot(p[0] - a[0], p[1] - a[1]) > 4) ?? s[s.length - 1];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
  const tip: Pt = [a[0] + ux * 13, a[1] + uy * 13], base: Pt = [a[0] + ux * 6, a[1] + uy * 6];
  return [tip, [base[0] - uy * 4, base[1] + ux * 4], [base[0] + uy * 4, base[1] - ux * 4]].map(p => p.join(',')).join(' ');
}

/**
 * Bé tô chữ theo nét mờ (có mũi tên và số thứ tự nét) bằng ngón tay hoặc chuột; đi lệch thì được nhắc và vẽ lại, không báo sai.
 * Máy không vẽ được (không có pointer events / canvas) hoặc bé bấm nút bàn tay thì bấm từng nét theo thứ tự.
 */
export default function LetterTrace({ kit, letter, onDone }: { kit: Kit; letter: string; onDone: (tried: boolean) => void }) {
  const { strokes, W } = useMemo(() => {
    const g = strokesFor(letter);
    return { strokes: g.strokes.map(s => s.map(([x, y]) => [x + PAD, y] as Pt)), W: g.width + PAD * 2 };
  }, [letter]);
  const [mode, setMode] = useState<'draw' | 'tap'>(() =>
    typeof window !== 'undefined' && 'PointerEvent' in window && !!document.createElement('canvas').getContext ? 'draw' : 'tap');
  const [filled, setFilled] = useState(0);
  const [done, setDone] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawn = useRef<Stroke[]>([]);
  const active = useRef(false);
  const tried = useRef(false);

  const redraw = () => {
    const c = canvas.current, ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    if (c.width !== Math.round(r.width * dpr)) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.setTransform(c.width / W, 0, 0, c.height / GLYPH_H, 0, 0);
    ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = getComputedStyle(c).color;
    for (const s of drawn.current) {
      ctx.beginPath();
      s.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      if (s.length === 1) ctx.lineTo(s[0][0] + 0.1, s[0][1]);
      ctx.stroke();
    }
  };
  // Đổi chế độ / chữ: xoá nét cũ (không chạy theo mỗi lần vẽ lại do phản hồi, kẻo mất nét bé đang tô).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { drawn.current = []; redraw(); }, [mode, W]);

  const finish = (wasTried: boolean) => { if (done) return; setDone(true); onDone(wasTried); };
  const nudge = (el: Element | null) => { kit.say(RETRY_ARROW, 'hint', kit.q.audioUrls?.retryArrow); shake(el as HTMLElement | null); };
  const point = (e: PointerEvent<HTMLCanvasElement>): Pt => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * GLYPH_H];
  };
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (done) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    active.current = true; tried.current = true;
    drawn.current.push([point(e)]); redraw();
  };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!active.current) return;
    drawn.current[drawn.current.length - 1].push(point(e)); redraw();
  };
  const up = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!active.current) return;
    active.current = false;
    const last = drawn.current[drawn.current.length - 1];
    if (last.length > 3 && onTrack(strokes, last) < ON_TRACK) { drawn.current = []; redraw(); nudge(e.currentTarget.parentElement); return; }
    if (traced(strokes, drawn.current)) finish(true);
  };
  const tap = (k: number, el: Element) => {
    tried.current = true;
    if (k !== filled) { nudge(el); return; }
    setFilled(k + 1);
    if (k + 1 >= strokes.length) finish(true);
  };
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;

  return <div className="kid-trace">
    <div className="kid-trace-pad" style={{ aspectRatio: `${W} / ${GLYPH_H}`, '--pad-ar': W / GLYPH_H } as CSSProperties}>
      <svg viewBox={`0 0 ${W} ${GLYPH_H}`} aria-hidden="true">
        <line className="kid-trace-rule" x1="0" x2={W} y1="45" y2="45" />
        <line className="kid-trace-rule" x1="0" x2={W} y1="80" y2="80" />
        {strokes.map((s, k) => <polyline key={k} className={`kid-trace-guide${mode === 'tap' && k < filled ? ' is-filled' : ''}`} points={s.map(p => p.join(',')).join(' ')} />)}
        {strokes.map((s, k) => <g key={`a${k}`} className="kid-trace-start">
          <polygon points={arrowOf(s)} />
          {mode === 'draw' && <><circle cx={s[0][0]} cy={s[0][1]} r="4.5" /><text x={s[0][0]} y={s[0][1] + 2} fontSize="6">{k + 1}</text></>}
        </g>)}
      </svg>
      {mode === 'draw'
        ? <canvas ref={canvas} className="kid-trace-ink" aria-label={`Vẽ chữ ${letter}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        : strokes.map((s, k) => <button key={k} type="button" className="kid-trace-dot" aria-label={`Nét ${k + 1}`} disabled={done || k < filled}
          style={{ left: pct(s[0][0], W), top: pct(s[0][1], GLYPH_H) }} onClick={e => tap(k, e.currentTarget.parentElement!)}>{k + 1}</button>)}
    </div>
    {!done && <div className="kid-actions">
      {mode === 'draw' && <button type="button" className="kid-btn3d is-sky kid-btn-icon" aria-label="Vẽ lại" title="Vẽ lại" onClick={() => { drawn.current = []; redraw(); }}><Eraser aria-hidden="true" /></button>}
      <button type="button" className="kid-btn3d is-sky kid-btn-icon" aria-label={mode === 'draw' ? 'Bấm từng nét' : 'Vẽ bằng tay'} title={mode === 'draw' ? 'Bấm từng nét' : 'Vẽ bằng tay'}
        onClick={() => { setFilled(0); setMode(mode === 'draw' ? 'tap' : 'draw'); }}>{mode === 'draw' ? <Hand aria-hidden="true" /> : <Pencil aria-hidden="true" />}</button>
      <button type="button" className="kid-btn3d is-sky" onClick={() => finish(tried.current)}><SkipForward aria-hidden="true" />Bỏ qua</button>
    </div>}
  </div>;
}
