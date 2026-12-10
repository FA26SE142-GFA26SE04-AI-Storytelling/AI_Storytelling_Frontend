/** Tiếng ếch "ộp ộp" tổng hợp bằng Web Audio (không cần file âm thanh). Trình duyệt không hỗ trợ thì im lặng. */
let ctx: AudioContext | null = null;

/** Một tiếng: bắt đầu sau `at` giây, giọng trượt từ `from` → `to` Hz trong `len` giây. */
type Note = { at: number; from: number; to: number; len: number };

/** Các kiểu kêu khác nhau để bé bấm nhiều không thấy nhàm; `wob` = độ rung "ồ ồ" (Hz), `tone` = độ sáng (lọc Hz). */
export const CROAKS: { notes: Note[]; wob: number; tone: number }[] = [
  // ộp ộp: hai tiếng ngắn, tiếng sau trầm hơn
  { notes: [{ at: 0, from: 230, to: 130, len: 0.15 }, { at: 0.17, from: 200, to: 110, len: 0.15 }], wob: 35, tone: 1100 },
  // ộ...ộp: một tiếng trầm, dài, ồ ồ chậm
  { notes: [{ at: 0, from: 170, to: 85, len: 0.3 }], wob: 26, tone: 900 },
  // ộp ộp ộp: ba tiếng nhanh, cao, ếch con
  { notes: [{ at: 0, from: 300, to: 190, len: 0.1 }, { at: 0.12, from: 290, to: 180, len: 0.1 }, { at: 0.24, from: 320, to: 200, len: 0.11 }], wob: 44, tone: 1500 },
  // rì-bịt: tiếng đầu trầm, tiếng sau vút lên
  { notes: [{ at: 0, from: 160, to: 120, len: 0.13 }, { at: 0.16, from: 150, to: 260, len: 0.16 }], wob: 38, tone: 1300 },
];

let last = -1;

/** Chọn kiểu kêu ngẫu nhiên, khác kiểu `prev` vừa kêu (prev < 0: chưa kêu lần nào). */
export function pickCroak(prev: number, rand = Math.random): number {
  if (prev < 0) return Math.floor(rand() * CROAKS.length);
  const i = Math.floor(rand() * (CROAKS.length - 1));
  return i >= prev ? i + 1 : i;
}

export function croak() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    last = pickCroak(last);
    const { notes, wob: wobHz, tone } = CROAKS[last];
    const t0 = ctx.currentTime;
    // Mỗi tiếng: sóng răng cưa hạ giọng + rung biên độ cho tiếng "ồ ồ" + lọc bớt chói.
    notes.forEach(({ at, from, to, len }) => {
      const t = t0 + at, c = ctx!;
      const osc = c.createOscillator(), wob = c.createOscillator(), wobGain = c.createGain(), am = c.createGain(), filter = c.createBiquadFilter(), gain = c.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + len * 0.93);
      // Rung biên độ trong khoảng 0.2–1 (0.6 ± 0.4), tách khỏi đường bao để không đổi dấu gây tiếng lách cách.
      wob.frequency.value = wobHz; wobGain.gain.value = 0.4; am.gain.value = 0.6;
      filter.type = "lowpass"; filter.frequency.value = tone;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
      wob.connect(wobGain).connect(am.gain);
      osc.connect(filter).connect(am).connect(gain).connect(c.destination);
      osc.start(t); wob.start(t); osc.stop(t + len + 0.01); wob.stop(t + len + 0.01);
    });
  } catch { /* không có Web Audio: bỏ qua tiếng kêu */ }
}
