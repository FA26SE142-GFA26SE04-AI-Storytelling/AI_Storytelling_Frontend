'use client';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Eraser, Hand, Pencil, SkipForward } from 'lucide-react';
import { shake } from '@/app/lib/motion';
import { GLYPH_H, coverage, onTrack, strokesFor, type Pt, type Stroke } from './letterStrokes';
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

/** Phần nét mẫu phải tô phủ để tính là xong nét đó. */
const STROKE_DONE = 0.8;

/**
 * Bé tô chữ theo nét mờ bằng ngón tay hoặc chuột, lần lượt từng nét: chỉ hiện nét đang tô (nhấp nháy, có số và mũi tên),
 * tô xong mới hiện nét tiếp theo. Đi lệch thì nét vừa vẽ bị xoá và được nhắc, không báo sai.
 * Máy không vẽ được (không có pointer events / canvas) hoặc bé bấm nút bàn tay thì bấm từng nét theo thứ tự.
 */
export default function LetterTrace({ kit, letter, onDone }: { kit: Kit; letter: string; onDone: (tried: boolean) => void }) {
  const { strokes, W } = useMemo(() => {
    const g = strokesFor(letter);
    return { strokes: g.strokes.map(s => s.map(([x, y]) => [x + PAD, y] as Pt)), W: g.width + PAD * 2 };
  }, [letter]);
  const [mode, setMode] = useState<'draw' | 'tap'>(() =>
    typeof window !== 'undefined' && 'PointerEvent' in window && !!document.createElement('canvas').getContext ? 'draw' : 'tap');
  const [cur, setCur] = useState(0);   // nét đang tô; các nét trước đã xong
  const [done, setDone] = useState(false);
  const [won, setWon] = useState(false);   // tô đủ mọi nét (không phải bấm Bỏ qua): chữ nhấp nháy xanh
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawn = useRef<Stroke[]>([]);
  const curInk = useRef<Stroke[]>([]);   // phần bé vẽ cho nét đang tô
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
  useEffect(() => { drawn.current = []; curInk.current = []; redraw(); }, [mode, W]);

  const finish = (wasTried: boolean) => { if (done) return; setDone(true); onDone(wasTried); };
  const next = () => {
    curInk.current = [];
    if (cur + 1 >= strokes.length) { setCur(strokes.length); setWon(true); finish(true); } else setCur(cur + 1);
  };
  const restart = () => { drawn.current = []; curInk.current = []; setCur(0); redraw(); };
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
    const guide = [strokes[cur]];
    if (last.length > 3 && onTrack(guide, last) < ON_TRACK) { drawn.current.pop(); redraw(); nudge(e.currentTarget.parentElement); return; }
    curInk.current.push(last);
    if (coverage(guide, curInk.current) >= STROKE_DONE) next();
  };
  const tap = () => { tried.current = true; next(); };
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;

  return <div className="kid-trace">
    <div className="kid-trace-pad" data-win={won || undefined} style={{ aspectRatio: `${W} / ${GLYPH_H}`, '--pad-ar': W / GLYPH_H } as CSSProperties}>
      <svg viewBox={`0 0 ${W} ${GLYPH_H}`} aria-hidden="true">
        <line className="kid-trace-rule" x1="0" x2={W} y1="45" y2="45" />
        <line className="kid-trace-rule" x1="0" x2={W} y1="80" y2="80" />
        {/* Chỉ vẽ các nét đã xong và nét đang tô; nét sau hiện khi tô xong nét trước. */}
        {strokes.slice(0, cur + 1).map((s, k) => <polyline key={k} className={`kid-trace-guide${k < cur ? ' is-filled' : ' is-active'}`} points={s.map(p => p.join(',')).join(' ')} />)}
        {!done && strokes[cur] && <g key={`a${cur}`} className="kid-trace-start">
          <polygon points={arrowOf(strokes[cur])} />
          {mode === 'draw' && <><circle cx={strokes[cur][0][0]} cy={strokes[cur][0][1]} r="4.5" /><text x={strokes[cur][0][0]} y={strokes[cur][0][1] + 2} fontSize="6">{cur + 1}</text></>}
        </g>}
      </svg>
      {mode === 'draw'
        ? <canvas ref={canvas} className="kid-trace-ink" aria-label={`Vẽ chữ ${letter}, nét ${Math.min(cur + 1, strokes.length)} trên ${strokes.length}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        : !done && strokes[cur] && <button key={cur} type="button" className="kid-trace-dot" aria-label={`Nét ${cur + 1}`}
          style={{ left: pct(strokes[cur][0][0], W), top: pct(strokes[cur][0][1], GLYPH_H) }} onClick={tap}>{cur + 1}</button>}
    </div>
    {!done && <div className="kid-actions">
      {mode === 'draw' && <button type="button" className="kid-btn3d is-sky kid-btn-icon" aria-label="Vẽ lại" title="Vẽ lại" onClick={restart}><Eraser aria-hidden="true" /></button>}
      <button type="button" className="kid-btn3d is-sky kid-btn-icon" aria-label={mode === 'draw' ? 'Bấm từng nét' : 'Vẽ bằng tay'} title={mode === 'draw' ? 'Bấm từng nét' : 'Vẽ bằng tay'}
        onClick={() => { setCur(0); setMode(mode === 'draw' ? 'tap' : 'draw'); }}>{mode === 'draw' ? <Hand aria-hidden="true" /> : <Pencil aria-hidden="true" />}</button>
      <button type="button" className="kid-btn3d is-sky" onClick={() => finish(tried.current)}><SkipForward aria-hidden="true" />Bỏ qua</button>
    </div>}
  </div>;
}
