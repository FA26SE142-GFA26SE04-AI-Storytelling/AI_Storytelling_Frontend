/**
 * Nét viết chữ thường tiếng Việt để bé tô theo (khung mỗi chữ rộng 50, cao 110: dòng kẻ trên 45, dòng kẻ dưới 80).
 * Mỗi nét là dãy điểm theo hướng viết; cung tròn tính theo độ trên màn hình (0 = phải, 90 = dưới, -90 = trên).
 * Chữ ghép (th, ng, nh…) là các chữ đặt cạnh nhau. Dấu thanh để giai đoạn sau (Backend chỉ khuyết chữ cái gốc).
 */
export type Pt = [number, number];
export type Stroke = Pt[];
export const GLYPH_W = 50, GLYPH_H = 110, GAP = 8;

const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number): Stroke => {
  const steps = Math.max(6, Math.ceil(Math.abs(to - from) / 15));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((from + (to - from) * i / steps) * Math.PI) / 180;
    return [Math.round((cx + rx * Math.cos(a)) * 10) / 10, Math.round((cy + ry * Math.sin(a)) * 10) / 10] as Pt;
  });
};
const line = (...pts: Pt[]): Stroke => pts;
const join = (...parts: Stroke[]): Stroke => parts.flat();

const bowl = arc(25, 62, 17, 18, -40, -400);            // vòng tròn của a, d, g, q (ngược chiều kim đồng hồ)
const caret = line([13, 36], [25, 27], [37, 36]);         // dấu mũ â, ê, ô
const horn = line([42, 46], [50, 38]);                     // râu ơ, ư
const breve = arc(25, 30, 10, 6, 0, 180);                  // dấu trăng ă

const BASE: Record<string, Stroke[]> = {
  a: [bowl, line([42, 44], [42, 80])],
  b: [line([8, 10], [8, 80]), arc(25, 62, 17, 18, 180, 540)],
  c: [arc(25, 62, 17, 18, -40, -320)],
  d: [bowl, line([42, 10], [42, 80])],
  đ: [bowl, line([42, 10], [42, 80]), line([30, 24], [50, 24])],
  e: [join(line([9, 62], [42, 62]), arc(25, 62, 17, 18, 0, -315))],
  g: [bowl, join(line([42, 44], [42, 92]), arc(27, 92, 15, 10, 0, 160))],
  h: [line([8, 10], [8, 80]), join(arc(25, 60, 17, 15, 180, 360), line([42, 60], [42, 80]))],
  i: [line([25, 45], [25, 80]), line([25, 29], [25, 33])],
  k: [line([8, 10], [8, 80]), line([40, 45], [8, 66]), line([18, 60], [42, 80])],
  l: [line([25, 10], [25, 80])],
  m: [line([4, 45], [4, 80]), join(arc(14.5, 60, 10.5, 14, 180, 360), line([25, 60], [25, 80])), join(arc(35.5, 60, 10.5, 14, 180, 360), line([46, 60], [46, 80]))],
  n: [line([8, 45], [8, 80]), join(arc(25, 60, 17, 15, 180, 360), line([42, 60], [42, 80]))],
  o: [arc(25, 62, 17, 18, -90, -450)],
  p: [line([8, 45], [8, 105]), arc(25, 62, 17, 18, 180, 540)],
  q: [bowl, line([42, 44], [42, 105])],
  r: [line([10, 45], [10, 80]), arc(26, 62, 16, 14, 180, 300)],
  s: [join(arc(25, 53, 15, 8.5, -20, -270), arc(25, 70, 15, 8.5, -90, 160))],
  t: [join(line([22, 22], [22, 74]), arc(30, 74, 8, 6, 180, 90)), line([10, 45], [36, 45])],
  u: [join(line([8, 45], [8, 64]), arc(25, 64, 17, 16, 180, 0)), line([42, 45], [42, 80])],
  v: [line([6, 45], [25, 80], [44, 45])],
  x: [line([8, 45], [42, 80]), line([42, 45], [8, 80])],
  y: [line([8, 45], [25, 78]), line([42, 45], [16, 105])],
};
const EXTRA: Record<string, [string, Stroke]> = { ă: ['a', breve], â: ['a', caret], ê: ['e', caret], ô: ['o', caret], ơ: ['o', horn], ư: ['u', horn] };

function glyph(ch: string): Stroke[] | null {
  if (BASE[ch]) return BASE[ch];
  const extra = EXTRA[ch];
  return extra ? [...BASE[extra[0]], extra[1]] : null;
}

/** Nét của cả chữ (chữ ghép đặt cạnh nhau) và bề rộng khung; chữ chưa có nét thì strokes rỗng (bé chỉ được bỏ qua). */
export function strokesFor(letter: string): { strokes: Stroke[]; width: number } {
  // Bỏ dấu thanh (huyền, sắc, ngã, hỏi, nặng), giữ dấu mũ / trăng / râu của chữ cái.
  const chars = [...letter.normalize('NFD').replace(/[\u0300\u0301\u0303\u0309\u0323]/g, '').normalize('NFC').toLowerCase()].filter(ch => ch.trim());
  const strokes: Stroke[] = [];
  chars.forEach((ch, i) => {
    const dx = i * (GLYPH_W + GAP);
    for (const s of glyph(ch) ?? []) strokes.push(s.map(([x, y]) => [x + dx, y] as Pt));
  });
  return { strokes, width: chars.length ? chars.length * GLYPH_W + (chars.length - 1) * GAP : GLYPH_W };
}

const dist2Seg = (p: Pt, a: Pt, b: Pt) => {
  const vx = b[0] - a[0], vy = b[1] - a[1], len = vx * vx + vy * vy;
  const t = len ? Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / len)) : 0;
  const dx = a[0] + t * vx - p[0], dy = a[1] + t * vy - p[1];
  return dx * dx + dy * dy;
};
/** Khoảng cách từ điểm tới nét gần nhất. */
export function distanceTo(strokes: Stroke[], p: Pt): number {
  let best = Infinity;
  for (const s of strokes) for (let i = 0; i < s.length; i++) best = Math.min(best, dist2Seg(p, s[i], s[Math.min(i + 1, s.length - 1)]));
  return Math.sqrt(best);
}
/** Tỉ lệ điểm bé vẽ nằm sát nét mẫu (để nhắc "đi theo mũi tên" khi lệch). */
export const onTrack = (strokes: Stroke[], drawn: Pt[], tolerance = 14) =>
  drawn.length ? drawn.filter(p => distanceTo(strokes, p) <= tolerance).length / drawn.length : 0;
/** Điểm cách đều nhau dọc theo nét (mỗi step đơn vị) để đo phần nét đã tô. */
function resample(strokes: Stroke[], step = 5): Pt[] {
  const out: Pt[] = [];
  for (const s of strokes) for (let i = 0; i < s.length; i++) {
    const a = s[i], b = s[i + 1];
    out.push(a);
    if (!b) continue;
    const n = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / step);
    for (let k = 1; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  return out;
}
/** Phần đã tô của nét mẫu tô ít nhất (điểm mẫu có nét bé vẽ đi qua gần), để không xong khi mới tô một nét. */
export function coverage(strokes: Stroke[], drawn: Stroke[], tolerance = 12): number {
  if (!strokes.length || !drawn.some(d => d.length)) return 0;
  return Math.min(...strokes.map(s => {
    const samples = resample([s]);
    return samples.filter(p => distanceTo(drawn, p) <= tolerance).length / samples.length;
  }));
}

/** Bé đã tô xong: vẽ ít nhất bằng số nét (nhấc tay giữa các nét) và nét mẫu nào cũng được tô đủ. */
export const traced = (strokes: Stroke[], drawn: Stroke[], done = 0.8) => drawn.length >= strokes.length && coverage(strokes, drawn) >= done;
