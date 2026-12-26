"use client";

import { useEffect, useLayoutEffect, useRef, useState, type DependencyList, type RefObject } from "react";
import { animate, stagger, svg } from "animejs";
import { flushSync } from "react-dom";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Hiệu ứng vào của từng màn bị bỏ khi đang Morph chuyển không gian: Morph đã là hiệu ứng vào, chạy thêm sẽ nháy sau khi xong. */
const entranceOff = () => prefersReducedMotion() || document.documentElement.classList.contains("ws-vt");

const clear = (els: Element[], props: string[]) =>
  els.forEach((el) => props.forEach((p) => (el as HTMLElement).style.removeProperty(p)));

/**
 * Cho các phần tử khớp selector trượt nhẹ từ dưới lên và hiện dần, lần lượt từng cái.
 * Xoá style inline khi xong để không đè lên hiệu ứng hover bằng CSS.
 */
export function useRiseIn<T extends HTMLElement = HTMLElement>(selector: string, deps: DependencyList, opts: { delay?: number; distance?: number } = {}): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useIsoLayoutEffect(() => {
    const root = ref.current;
    if (!root || entranceOff()) return;
    const els = Array.from(root.querySelectorAll<HTMLElement>(selector));
    if (els.length === 0) return;
    const anim = animate(els, {
      opacity: [0, 1],
      translateY: [opts.distance ?? 14, 0],
      delay: stagger(opts.delay ?? 45, { start: 20 }),
      duration: 460,
      ease: "outExpo",
      onComplete: () => clear(els, ["opacity", "transform"]),
    });
    return () => { anim.revert(); clear(els, ["opacity", "transform"]); };
  }, deps);
  return ref;
}

/**
 * Gắn class `below` cho phần tử còn nằm dưới màn hình và gỡ ra khi đã lăn tới, để CSS cho nó nổi lên.
 * Lăn ngược lên tới khi phần tử khuất hẳn bên dưới thì gắn lại, lần sau lăn tới sẽ nổi lên lần nữa.
 */
export function useScrollRise<T extends HTMLElement = HTMLElement>(selector: string, below: string): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || prefersReducedMotion()) return;
    const els = Array.from(root.querySelectorAll<HTMLElement>(selector));
    const observer = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.intersectionRatio >= 0.3) e.target.classList.remove(below);
      else if (!e.isIntersecting && e.boundingClientRect.top > 0) e.target.classList.add(below);
    }), { threshold: [0, 0.3] });
    els.forEach((el) => observer.observe(el));
    return () => { observer.disconnect(); els.forEach((el) => el.classList.remove(below)); };
  }, [selector, below]);
  return ref;
}

/** Nhấc hình lên chậm rồi hạ về vị trí ban đầu mà không dịch bố cục. */
export function useFloat<T extends HTMLElement>(selector: string): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const target = ref.current?.querySelector<HTMLElement>(selector);
    if (!target) return;

    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let animation: ReturnType<typeof animate> | undefined;
    const update = () => {
      animation?.revert();
      animation = motionPreference.matches ? undefined : animate(target, {
        translateY: [0, -20],
        duration: 3200,
        ease: "inOutSine",
        alternate: true,
        loop: true,
      });
    };

    update();
    motionPreference.addEventListener("change", update);
    return () => {
      motionPreference.removeEventListener("change", update);
      animation?.revert();
    };
  }, [selector]);
  return ref;
}

/** Các cột biểu đồ mọc lên từ 0 đến chiều cao ghi trong data-h (tránh đọc style đã bị animation ghi đè). */
export function useGrowBars<T extends HTMLElement = HTMLElement>(selector: string, deps: DependencyList): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useIsoLayoutEffect(() => {
    const root = ref.current;
    if (!root || entranceOff()) return;
    const bars = Array.from(root.querySelectorAll<HTMLElement>(selector));
    const targets = bars.map((b) => b.dataset.h ?? (b.style.height || "0%"));
    bars.forEach((b) => { b.style.height = "0%"; });
    const anims = bars.map((b, i) => animate(b, { height: ["0%", targets[i]], delay: 80 + i * 70, duration: 750, ease: "outBack(1.4)", onComplete: () => { b.style.height = targets[i]; } }));
    return () => { anims.forEach((a) => a.revert()); bars.forEach((b, i) => { b.style.height = targets[i]; }); };
  }, deps);
  return ref;
}

/** Vẽ dần các cung của biểu đồ tròn (mỗi cung có strokeDasharray "độ-dài khoảng-trống"). */
export function useDrawDonut<T extends SVGElement = SVGSVGElement>(deps: DependencyList): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useIsoLayoutEffect(() => {
    const root = ref.current;
    if (!root || entranceOff()) return;
    const arcs = Array.from(root.querySelectorAll<SVGCircleElement>("circle[data-d]"));
    const finals = arcs.map((c) => c.dataset.d ?? c.getAttribute("stroke-dasharray") ?? "");
    arcs.forEach((c) => c.setAttribute("stroke-dasharray", "0 101"));
    const anims = arcs.map((c, i) => animate(c, { strokeDasharray: ["0 101", finals[i]], delay: i * 160, duration: 900, ease: "outCubic", onComplete: () => c.setAttribute("stroke-dasharray", finals[i]) }));
    return () => { anims.forEach((a) => a.revert()); arcs.forEach((c, i) => c.setAttribute("stroke-dasharray", finals[i])); };
  }, deps);
  return ref;
}

/** Số đếm dần từ giá trị cũ (lần đầu từ 0) lên `target` sau `delay` ms; tắt chuyển động thì hiện ngay. */
export function useCountUp(target: number, duration = 1200, delay = 0): number {
  const [value, setValue] = useState(() => (prefersReducedMotion() ? target : 0));
  const shown = useRef(value);
  useEffect(() => {
    const from = shown.current;
    if (from === target) return;
    let frame = 0, start: number | undefined;
    const tick = (time: number) => {
      start ??= time;
      const p = prefersReducedMotion() ? 1 : Math.min((time - start) / duration, 1);
      shown.current = Math.round(from + (target - from) * (1 - (1 - p) ** 3));
      setValue(shown.current);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    const timer = window.setTimeout(() => { frame = requestAnimationFrame(tick); }, delay);
    return () => { window.clearTimeout(timer); cancelAnimationFrame(frame); };
  }, [target, duration, delay]);
  return value;
}

/** Chạy hiệu ứng "bật lên" một lần mỗi khi `key` đổi (toast, huy hiệu, bước hoàn thành…). */
export function usePop<T extends HTMLElement = HTMLElement>(key: unknown, scaleFrom = 0.9): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el || entranceOff()) return;
    const anim = animate(el, { scale: [scaleFrom, 1], opacity: [0, 1], duration: 420, ease: "outBack(2)", onComplete: () => clear([el], ["transform", "opacity"]) });
    return () => { anim.revert(); clear([el], ["transform", "opacity"]); };
  }, [key, scaleFrom]);
  return ref;
}

/** Chuyển nội dung: trượt ngang + hiện dần mỗi khi `key` đổi (lật trang, đổi cảnh). */
export function useSwap<T extends HTMLElement = HTMLElement>(key: unknown, dir = 1): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el || entranceOff()) return;
    const anim = animate(el, { opacity: [0, 1], translateX: [24 * dir, 0], duration: 380, ease: "outCubic", onComplete: () => clear([el], ["transform", "opacity"]) });
    return () => { anim.revert(); clear([el], ["transform", "opacity"]); };
  }, [key]);
  return ref;
}

/** Lắc nhẹ phần tử (đáp án sai). */
export function shake(el: HTMLElement | null) {
  if (!el || prefersReducedMotion()) return;
  animate(el, { translateX: [0, -8, 8, -6, 6, 0], duration: 420, ease: "inOutSine", onComplete: () => clear([el], ["transform"]) });
}

/** Nảy nhẹ phần tử (đáp án đúng, nhận sao). */
export function bounce(el: HTMLElement | null) {
  if (!el || prefersReducedMotion()) return;
  animate(el, { scale: [1, 1.06, 1], duration: 480, ease: "outBack(3)", onComplete: () => clear([el], ["transform"]) });
}

/** Nháy sáng phần tử để chỉ chỗ cần nhìn. Chỉ đổi màu, không di chuyển, nên vẫn chạy khi bật "giảm chuyển động". */
export function spotlight(el: HTMLElement) {
  const off = { backgroundColor: "transparent", boxShadow: "0 0 0 0 transparent", borderRadius: "12px" };
  const on = { backgroundColor: "color-mix(in srgb, var(--gold) 38%, transparent)", boxShadow: "0 0 0 6px var(--gold)", borderRadius: "12px" };
  el.animate([off, { ...on, offset: 0.12 }, { ...on, offset: 0.65 }, off], { duration: 1800, easing: "ease-out" });
}

/** Rung kiểu thạch khi bấm (nút mở / đóng): bóp ngang rồi bật lại, nảy vài nhịp. */
export function jelly(el: HTMLElement | null) {
  if (!el || prefersReducedMotion()) return;
  animate(el, { scaleX: [1, 0.9, 1.07, 0.98, 1], scaleY: [1, 1.08, 0.95, 1.02, 1], duration: 560, ease: "outQuad", onComplete: () => clear([el], ["transform"]) });
}

/**
 * Đổi theme với vòng tròn lan ra từ điểm bấm (View Transitions API).
 * Pseudo-element của view transition không animejs nào chạm tới được nên dùng Web Animations API.
 * Trình duyệt không hỗ trợ hoặc bật "giảm chuyển động" thì đổi ngay.
 */
export function circleReveal(x: number, y: number, update: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
  if (!doc.startViewTransition || prefersReducedMotion()) { update(); return; }
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const transition = doc.startViewTransition(() => flushSync(update));
  void transition.ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 700, easing: "cubic-bezier(.4,0,.2,1)", pseudoElement: "::view-transition-new(root)" },
    );
  }).catch(() => {});
}

const PAGE_PARTS = ".kid-reader-visual, .kid-story-caption";
let turning = false;

/**
 * Lật trang truyện của bé: tranh và chữ đang hiện mờ dần, rồi mới đổi trang. Trang mới hiện dần bằng CSS khi được
 * dựng (child-reading.css); đổi tranh trong cùng cảnh không dựng lại nên hiện dần ở đây. Không dùng View Transitions vì
 * màn đọc dựng lại khung sau khi đổi state, ảnh chụp "trang mới" sẽ là trang cũ và transition bị huỷ.
 * Đang lật thì bỏ lần bấm chồng để bé không nhảy nhiều trang; bật "giảm chuyển động" thì đổi ngay.
 */
export function fadePage(update: () => void) {
  if (prefersReducedMotion()) { update(); return; }
  if (turning) return;
  const old = Array.from(document.querySelectorAll<HTMLElement>(PAGE_PARTS));
  if (old.length === 0) { update(); return; }
  turning = true;
  animate(old, {
    opacity: [1, 0],
    duration: 200,
    ease: "inQuad",
    onComplete: () => {
      try { update(); } catch (e) { clear(old, ["opacity"]); turning = false; throw e; }
      // Chờ React dựng xong trang mới; phần tử cũ còn trên trang (cùng cảnh) thì hiện dần lại.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const kept = old.filter((el) => el.isConnected);
        if (kept.length === 0) { turning = false; return; }
        animate(kept, { opacity: [0, 1], duration: 300, ease: "outQuad", onComplete: () => { clear(kept, ["opacity"]); turning = false; } });
      }));
    },
  });
}

/** Gợn nước lan ra tại mọi điểm bấm trên màn hình (gắn một lần ở cấp cao nhất). */
export function useClickRipple() {
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const onClick = (e: MouseEvent) => {
      // detail = 0: click do bàn phím hoặc mã gọi, không có điểm bấm thật.
      if (e.detail === 0) return;
      const ring = document.createElement("span");
      ring.className = "click-ripple";
      ring.style.left = `${e.clientX}px`;
      ring.style.top = `${e.clientY}px`;
      document.body.appendChild(ring);
      animate(ring, { scale: [0.2, 1], opacity: [0.55, 0], duration: 650, ease: "outQuad", onComplete: () => ring.remove() });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
}

const MORPH_SELECTOR = ".ph, .display, h1, h2, h3, button, .chip, .tag, .inp, textarea, select, label, svg, img, [data-morph]";

const outside = (r: DOMRect, box: DOMRect) => r.bottom < box.top || r.top > box.bottom || r.right < box.left || r.left > box.right;

/**
 * Khoá ghép đôi kiểu Morph của PowerPoint: số thứ tự khung + (data-morph, hoặc thẻ + chữ hiển thị).
 * Chỉ ghép trong cùng một khung để phần tử không bay xuyên qua khung khác; chỉ lấy phần tử đang nhìn thấy.
 */
function morphKeys(panes: HTMLElement[]): Map<string, HTMLElement> {
  const seen = new Map<string, HTMLElement | null>();
  panes.forEach((pane, i) => {
    const box = pane.getBoundingClientRect();
    pane.querySelectorAll<HTMLElement>(MORPH_SELECTOR).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8 || outside(r, box)) return;
      const text = (el.dataset.morph ?? el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
      if (!text) return;
      const key = `${i}|${el.dataset.morph ? "d" : el.tagName}:${text}`;
      seen.set(key, seen.has(key) ? null : el);
    });
  });
  const out = new Map<string, HTMLElement>();
  seen.forEach((el, key) => { if (el) out.set(key, el); });
  return out;
}

type Frame = { backgroundColor: string; borderRadius: string; rect: DOMRect };
const frameOf = (el: HTMLElement): Frame => { const s = getComputedStyle(el); return { backgroundColor: s.backgroundColor, borderRadius: s.borderRadius, rect: el.getBoundingClientRect() }; };

/**
 * Khung chỉ có ở một bên được ép dẹt về mép vùng làm việc gần nhất (cột thì ép theo chiều ngang,
 * hàng thì theo chiều dọc). Hai đầu đều là bố cục không chồng nhau và mọi khung chạy cùng nhịp,
 * nên suốt quá trình di chuyển các khung không đè lên nhau.
 */
function collapsed(r: DOMRect, stage: DOMRect): DOMRect {
  if (r.height >= stage.height * 0.9) {
    const x = r.left - stage.left <= stage.right - r.right ? stage.left : stage.right;
    return new DOMRect(x, r.top, 0, r.height);
  }
  const y = r.top - stage.top <= stage.bottom - r.bottom ? stage.top : stage.bottom;
  return new DOMRect(r.left, y, r.width, 0);
}

const box = (r: DOMRect) => ({ transform: `translate(${r.left}px, ${r.top}px)`, width: `${r.width}px`, height: `${r.height}px` });

/**
 * Đổi không gian làm việc kiểu Morph của PowerPoint. Khung thứ i của màn cũ và màn mới là
 * CÙNG một khung: ảnh chụp bỏ nền/viền, khung do ::view-transition-group vẽ và co giãn,
 * dời chỗ, đổi màu nền liên tục; chỉ nội dung bên trong mờ đổi. Phần tử trùng nhau trong
 * cùng khung (tiêu đề, nút, chip, ô nhập… cùng chữ) bay thẳng sang vị trí mới.
 * Khung thừa thì ép dẹt vào mép, khung thiếu thì mở ra từ mép. Không hỗ trợ hoặc bật "giảm chuyển động" thì đổi ngay.
 */
/** Hiệu ứng chuyển trang đang chạy (nếu có). Lớp ảnh chụp của nó nằm trên mọi thứ, kể cả hộp thoại. */
let activeTransition: Promise<void> | null = null;

/** Đợi chuyển trang xong; hộp thoại mở ngay khi vào trang cần đợi để không bị ảnh chụp đè lên. */
export function workspaceTransitionDone(): Promise<void> {
  return activeTransition ?? Promise.resolve();
}

export function transitionWorkspace(update: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> } };
  const panes = () => Array.from(document.querySelectorAll<HTMLElement>(".stage .ws > *"));
  const stageEl = document.querySelector<HTMLElement>(".stage");
  if (!doc.startViewTransition || !stageEl || prefersReducedMotion()) { update(); return; }
  const tag = (el: HTMLElement, name: string) => { el.style.viewTransitionName = name; };
  const root = document.documentElement;
  const stage = stageEl.getBoundingClientRect();

  const oldPanes = panes();
  const oldFrames = oldPanes.map(frameOf);
  let newFrames: Frame[] = [];
  const names = new Map<string, string>();
  oldPanes.forEach((el, i) => tag(el, `pane-${i}`));
  let i = 0;
  morphKeys(oldPanes).forEach((el, key) => { const n = `m-${i++}`; names.set(key, n); tag(el, n); });
  root.classList.add("ws-vt"); // bỏ nền/viền khỏi ảnh chụp, khung do group vẽ
  root.classList.add("ws-morph"); // giữ luôn: tắt hẳn animation wsin của .ws, tránh nó chạy lại khi gỡ ws-vt

  const transition = doc.startViewTransition(() => {
    flushSync(update);
    const next = panes();
    root.classList.remove("ws-vt");
    newFrames = next.map(frameOf);
    root.classList.add("ws-vt");
    next.forEach((el, j) => tag(el, `pane-${j}`));
    morphKeys(next).forEach((el, key) => { const n = names.get(key); if (n) tag(el, n); });
  });

  const mine: Animation[] = [];
  const opts = { duration: 700, easing: "cubic-bezier(.65, 0, .25, 1)", fill: "both" as const };
  void transition.ready.then(() => {
    const count = Math.max(oldFrames.length, newFrames.length);
    for (let k = 0; k < count; k++) {
      const a = oldFrames[k], b = newFrames[k];
      const pseudoElement = `::view-transition-group(pane-${k})`;
      if (a && b) {
        mine.push(root.animate({ backgroundColor: [a.backgroundColor, b.backgroundColor], borderRadius: [a.borderRadius, b.borderRadius] }, { ...opts, pseudoElement }));
      } else {
        const f = (a ?? b)!;
        const frames = a ? [box(a.rect), box(collapsed(a.rect, stage))] : [box(collapsed(b.rect, stage)), box(b.rect)];
        mine.push(root.animate(frames.map((p) => ({ ...p, backgroundColor: f.backgroundColor, borderRadius: f.borderRadius })), { ...opts, pseudoElement }));
      }
    }
  }).catch(() => {});

  let cleaned = false;
  const done = () => {
    if (cleaned) return;
    cleaned = true;
    mine.forEach((a) => a.cancel());
    root.classList.remove("ws-vt");
    document.querySelectorAll<HTMLElement>("[style*='view-transition-name']").forEach((el) => el.style.removeProperty("view-transition-name"));
  };
  const finished = transition.finished.then(done, done);
  activeTransition = finished;
  void finished.then(() => { if (activeTransition === finished) activeTransition = null; });
}

export function magnetOffset(pointer: number, center: number, strength = 0.25, max = 10): number {
  return Math.min(max, Math.max(-max, (pointer - center) * strength));
}

/** Chuột di chuyển: nền/lá/thẻ dịch theo (--px,--py); nút .kid-btn3d hút nhẹ về con trỏ (--mag-x,--mag-y). Chỉ bật với chuột và không giảm chuyển động. */
export function usePointerPlay<T extends HTMLElement = HTMLElement>(selector = ".kid-btn3d"): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || prefersReducedMotion() || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let raf = 0;
    let last: PointerEvent | null = null;
    let magnet: HTMLElement | null = null;
    const clearMagnet = () => {
      magnet?.style.removeProperty("--mag-x");
      magnet?.style.removeProperty("--mag-y");
      magnet = null;
    };
    const clamp = (v: number) => Math.round(Math.min(1, Math.max(-1, v)) * 1000) / 1000;
    const frame = () => {
      raf = 0;
      const e = last;
      if (!e) return;
      const r = root.getBoundingClientRect();
      root.style.setProperty("--px", String(clamp((e.clientX - (r.left + r.width / 2)) / (r.width / 2))));
      root.style.setProperty("--py", String(clamp((e.clientY - (r.top + r.height / 2)) / (r.height / 2))));
      const found = e.target instanceof Element ? e.target.closest<HTMLElement>(selector) : null;
      const btn = found && root.contains(found) && !(found as HTMLButtonElement).disabled ? found : null;
      if (btn !== magnet) clearMagnet();
      if (btn) {
        const b = btn.getBoundingClientRect();
        btn.style.setProperty("--mag-x", `${magnetOffset(e.clientX, b.left + b.width / 2)}px`);
        btn.style.setProperty("--mag-y", `${magnetOffset(e.clientY, b.top + b.height / 2)}px`);
        magnet = btn;
      }
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      last = e;
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const onLeave = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      last = null;
      root.style.setProperty("--px", "0");
      root.style.setProperty("--py", "0");
      clearMagnet();
    };
    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerleave", onLeave);
    return () => {
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerleave", onLeave);
      cancelAnimationFrame(raf);
      root.style.removeProperty("--px");
      root.style.removeProperty("--py");
      clearMagnet();
    };
  }, [selector]);
  return ref;
}

/**
 * Tự lướt một hàng ngang cuộn được (hàng truyện nổi bật): mỗi `intervalMs` cuộn thêm một thẻ, tới cuối thì quay về đầu.
 * Dừng khi rê chuột hoặc focus vào hàng, khi tab bị ẩn, và một lúc sau khi người dùng tự cuộn/chạm/bấm mũi tên.
 * Tắt hẳn khi bật "giảm chuyển động".
 */
export function useAutoScroll<T extends HTMLElement = HTMLElement>(ref: RefObject<T | null>, enabled = true, intervalMs = 3500, idleMs = 6000) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled || prefersReducedMotion()) return;
    const zone = el.parentElement ?? el;
    let hover = false, focus = false, resumeAt = 0;
    const nudge = () => { resumeAt = Date.now() + idleMs; };
    const tick = () => {
      if (hover || focus || document.hidden || Date.now() < resumeAt) return;
      if (el.scrollWidth - el.clientWidth < 4) return;
      const first = el.firstElementChild as HTMLElement | null;
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      const step = (first?.offsetWidth ?? el.clientWidth * 0.8) + gap;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
      el.scrollTo({ left: atEnd ? 0 : el.scrollLeft + step, behavior: "smooth" });
    };
    const id = window.setInterval(tick, intervalMs);
    const on: [string, EventListener][] = [
      ["mouseenter", () => { hover = true; }],
      ["mouseleave", () => { hover = false; }],
      ["focusin", () => { focus = true; }],
      ["focusout", () => { focus = false; }],
      ["pointerdown", nudge], ["wheel", nudge], ["touchstart", nudge],
    ];
    on.forEach(([e, f]) => zone.addEventListener(e, f, { passive: true }));
    return () => { window.clearInterval(id); on.forEach(([e, f]) => zone.removeEventListener(e, f)); };
  }, [ref, enabled, intervalMs, idleMs]);
}

/** Vẽ dần các nét SVG khớp selector (mũi tên vẽ tay), lần lượt từng nét sau `delay` ms. */
export function useDrawIn<T extends HTMLElement = HTMLElement>(selector: string, deps: DependencyList, delay = 900): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useIsoLayoutEffect(() => {
    const root = ref.current;
    if (!root || entranceOff()) return;
    const paths = Array.from(root.querySelectorAll<SVGGeometryElement>(selector));
    if (paths.length === 0) return;
    const anim = animate(svg.createDrawable(paths), { draw: ["0 0", "0 1"], delay: stagger(220, { start: delay }), duration: 800, ease: "inOutQuad" });
    return () => { anim.revert(); };
  }, deps);
  return ref;
}

/**
 * Dải thẻ chạy ngang vô tận (danh sách được render 2 lần liền nhau trong `.ld-reel-track`) và uốn cong theo vị trí:
 * mỗi `.ld-reel-card` nhận --bend (-1..1, âm = bên trái) và --bend-abs để CSS xoay/phóng. Dừng khi rê chuột hoặc focus vào dải.
 * Giảm chuyển động: không chạy, chỉ uốn cong một lần.
 */
export function useReelMarquee<T extends HTMLElement = HTMLElement>(enabled: boolean, pxPerSecond = 36): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const root = ref.current;
    const track = root?.querySelector<HTMLElement>(".ld-reel-track");
    if (!root || !track || !enabled) return;
    const cards = Array.from(track.querySelectorAll<HTMLElement>(".ld-reel-card"));
    let centers: number[] = [], loop = 0, half = 1, x = 0, last = 0, raf = 0, hold = false;
    const measure = () => {
      centers = cards.map((c) => c.offsetLeft + c.offsetWidth / 2);
      loop = track.scrollWidth / 2;
      half = root.clientWidth / 2 || 1;
    };
    const bend = () => {
      cards.forEach((c, i) => {
        const d = Math.max(-1.2, Math.min(1.2, (centers[i] + x - half) / half));
        c.style.setProperty("--bend", d.toFixed(3));
        c.style.setProperty("--bend-abs", Math.abs(d).toFixed(3));
      });
    };
    const still = prefersReducedMotion();
    const frame = (t: number) => {
      const dt = last ? Math.min(t - last, 64) : 0;
      last = t;
      if (!hold && loop > 0) {
        x -= (pxPerSecond * dt) / 1000;
        if (x <= -loop) x += loop;
        track.style.transform = `translate3d(${x}px, 0, 0)`;
      }
      bend();
      raf = requestAnimationFrame(frame);
    };
    measure();
    if (still) { x = -(loop - root.clientWidth) / 2; track.style.transform = `translate3d(${x}px, 0, 0)`; bend(); }
    else raf = requestAnimationFrame(frame);
    const ro = new ResizeObserver(() => { measure(); bend(); });
    ro.observe(root);
    const stop = () => { hold = true; };
    const go = () => { hold = false; };
    const onEnter = (e: PointerEvent) => { if (e.pointerType === "mouse") stop(); };
    const onOut = (e: FocusEvent) => { if (!root.contains(e.relatedTarget as Node | null)) go(); };
    root.addEventListener("pointerenter", onEnter);
    root.addEventListener("pointerleave", go);
    root.addEventListener("focusin", stop);
    root.addEventListener("focusout", onOut);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      root.removeEventListener("pointerenter", onEnter);
      root.removeEventListener("pointerleave", go);
      root.removeEventListener("focusin", stop);
      root.removeEventListener("focusout", onOut);
      track.style.removeProperty("transform");
      cards.forEach((c) => { c.style.removeProperty("--bend"); c.style.removeProperty("--bend-abs"); });
    };
  }, [enabled, pxPerSecond]);
  return ref;
}
