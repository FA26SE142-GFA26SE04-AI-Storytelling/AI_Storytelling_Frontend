'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

export type TalePosition = { x: number; y: number };
export type TaleBubbleSide = 'left' | 'right';
export type TaleVerticalAlign = 'top' | 'center' | 'bottom';
export type TaleVelocity = { vx: number; vy: number };

export const TALE_POS_STORAGE_KEY = 'kid-tale-pos';
const DRAG_THRESHOLD_PX = 6;
const DEFAULT_BOX_SIZE = 112;
const KEY_NUDGE_PX = 24;

export function clampTalePosition(
  pos: TalePosition,
  boxSize: number,
  viewport: { width: number; height: number },
  pad = 12,
): TalePosition {
  const maxX = Math.max(pad, viewport.width - boxSize - pad);
  const maxY = Math.max(pad, viewport.height - boxSize - pad);
  return {
    x: Math.round(Math.min(maxX, Math.max(pad, pos.x))),
    y: Math.round(Math.min(maxY, Math.max(pad, pos.y))),
  };
}

export function taleBubbleSide(x: number, boxSize: number, viewportWidth: number): TaleBubbleSide {
  return x + boxSize / 2 > viewportWidth / 2 ? 'left' : 'right';
}

export function taleVerticalAlign(y: number, boxSize: number, viewportHeight: number): TaleVerticalAlign {
  if (y < viewportHeight * 0.25) return 'top';
  if (y + boxSize > viewportHeight * 0.72) return 'bottom';
  return 'center';
}

export function taleBubbleMaxWidth(
  x: number,
  boxSize: number,
  viewportWidth: number,
  side: TaleBubbleSide,
  pad = 16,
): number {
  const avail = side === 'right' ? viewportWidth - (x + boxSize + pad) : x - pad;
  return Math.round(Math.max(200, Math.min(360, avail)));
}

function readStoredPosition(): TalePosition | null {
  try {
    const raw = localStorage.getItem(TALE_POS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (
      parsed &&
      typeof parsed === 'object' &&
      'x' in parsed &&
      'y' in parsed &&
      typeof (parsed as TalePosition).x === 'number' &&
      typeof (parsed as TalePosition).y === 'number' &&
      Number.isFinite((parsed as TalePosition).x) &&
      Number.isFinite((parsed as TalePosition).y)
    ) {
      return { x: (parsed as TalePosition).x, y: (parsed as TalePosition).y };
    }
  } catch {
    // Bỏ qua lỗi lưu trữ trình duyệt.
  }
  return null;
}

function writeStoredPosition(pos: TalePosition | null) {
  try {
    if (pos) localStorage.setItem(TALE_POS_STORAGE_KEY, JSON.stringify(pos));
    else localStorage.removeItem(TALE_POS_STORAGE_KEY);
  } catch {
    // Bỏ qua lỗi lưu trữ trình duyệt.
  }
}

function currentBoxSize(el: HTMLElement | null): number {
  const rect = el?.getBoundingClientRect();
  return rect && rect.width > 0 ? Math.min(rect.width, rect.height) : DEFAULT_BOX_SIZE;
}

function viewportOf() {
  return { width: window.innerWidth, height: window.innerHeight };
}

/** Bỏ cú click sinh ra từ lần bấm đang diễn ra; thao tác kế tiếp của bé không bị chặn. */
function swallowNextClick() {
  const stop = () => {
    window.removeEventListener('click', onClick, true);
    window.removeEventListener('pointerdown', stop, true);
    window.removeEventListener('keydown', stop, true);
  };
  const onClick = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    stop();
  };
  window.addEventListener('click', onClick, true);
  window.addEventListener('pointerdown', stop, true);
  window.addEventListener('keydown', stop, true);
}

/**
 * Cho phép kéo thả hoặc bấm nút "Di chuyển" rồi rê chuột để đặt Tale ở bất kỳ vị trí nào
 * trên màn hình. Vị trí được giới hạn trong khung nhìn và lưu cục bộ trong localStorage.
 */
export function useTalePosition(rootRef: RefObject<HTMLDivElement | null>) {
  const [pos, setPos] = useState<TalePosition | null>(null);
  const [side, setSide] = useState<TaleBubbleSide>('right');
  const [vAlign, setVAlign] = useState<TaleVerticalAlign>('center');
  const [bubbleMaxW, setBubbleMaxW] = useState<number | null>(null);
  const [mode, setMode] = useState<'idle' | 'dragging' | 'carrying'>('idle');

  const livePosRef = useRef<TalePosition | null>(null);
  const prevPosRef = useRef<TalePosition | null>(null);
  const velocityRef = useRef<TaleVelocity>({ vx: 0, vy: 0 });
  const suppressClickRef = useRef(false);
  const sideRef = useRef<TaleBubbleSide>('right');
  const vAlignRef = useRef<TaleVerticalAlign>('center');
  const posRef = useRef<TalePosition | null>(null);

  useEffect(() => { posRef.current = pos; }, [pos]);
  useEffect(() => { sideRef.current = side; }, [side]);
  useEffect(() => { vAlignRef.current = vAlign; }, [vAlign]);

  const applyDomPosition = useCallback((next: TalePosition, boxSize: number) => {
    const nextSide = taleBubbleSide(next.x, boxSize, window.innerWidth);
    const maxW = taleBubbleMaxWidth(next.x, boxSize, window.innerWidth, nextSide);
    const el = rootRef.current;
    if (el) {
      el.style.setProperty('--tale-x', `${next.x}px`);
      el.style.setProperty('--tale-y', `${next.y}px`);
      el.style.setProperty('--tale-bubble-max-w', `${maxW}px`);
    }
    livePosRef.current = next;
    if (nextSide !== sideRef.current) {
      sideRef.current = nextSide;
      setSide(nextSide);
    }
    const nextVAlign = taleVerticalAlign(next.y, boxSize, window.innerHeight);
    if (nextVAlign !== vAlignRef.current) {
      vAlignRef.current = nextVAlign;
      setVAlign(nextVAlign);
    }
  }, [rootRef]);

  const clearToDocked = useCallback(() => {
    const el = rootRef.current;
    if (el) {
      el.style.removeProperty('--tale-x');
      el.style.removeProperty('--tale-y');
      el.style.removeProperty('--tale-bubble-max-w');
    }
    livePosRef.current = null;
    posRef.current = null;
    sideRef.current = 'right';
    vAlignRef.current = 'center';
    setPos(null);
    setSide('right');
    setVAlign('center');
    setBubbleMaxW(null);
  }, [rootRef]);

  const commitPosition = useCallback((next: TalePosition, boxSize: number) => {
    const clamped = clampTalePosition(next, boxSize, viewportOf());
    const nextSide = taleBubbleSide(clamped.x, boxSize, window.innerWidth);
    applyDomPosition(clamped, boxSize);
    setPos(clamped);
    setBubbleMaxW(taleBubbleMaxWidth(clamped.x, boxSize, window.innerWidth, nextSide));
    posRef.current = clamped;
    writeStoredPosition(clamped);
    velocityRef.current = { vx: 0, vy: 0 };
  }, [applyDomPosition]);

  // Nạp vị trí đã lưu trên trình duyệt và giữ trong khung nhìn khi đổi kích thước cửa sổ
  useEffect(() => {
    const saved = readStoredPosition();
    if (saved) {
      const boxSize = currentBoxSize(rootRef.current);
      const clamped = clampTalePosition(saved, boxSize, viewportOf());
      livePosRef.current = clamped;
      posRef.current = clamped;
      const nextSide = taleBubbleSide(clamped.x, boxSize, window.innerWidth);
      const nextVAlign = taleVerticalAlign(clamped.y, boxSize, window.innerHeight);
      const maxW = taleBubbleMaxWidth(clamped.x, boxSize, window.innerWidth, nextSide);
      sideRef.current = nextSide;
      vAlignRef.current = nextVAlign;
      setPos(clamped);
      setSide(nextSide);
      setVAlign(nextVAlign);
      setBubbleMaxW(maxW);
    }

    const onResize = () => {
      const cur = livePosRef.current ?? posRef.current;
      if (!cur) return;
      const boxSize = currentBoxSize(rootRef.current);
      const clamped = clampTalePosition(cur, boxSize, viewportOf());
      const nextSide = taleBubbleSide(clamped.x, boxSize, window.innerWidth);
      applyDomPosition(clamped, boxSize);
      setPos(clamped);
      setBubbleMaxW(taleBubbleMaxWidth(clamped.x, boxSize, window.innerWidth, nextSide));
      posRef.current = clamped;
      writeStoredPosition(clamped);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [applyDomPosition, rootRef]);

  // Chế độ bấm "Di chuyển" rồi rê chuột tới nơi muốn đặt (click để thả, Esc để huỷ, phím mũi tên để nhích)
  useEffect(() => {
    if (mode !== 'carrying') return;
    const boxSize = currentBoxSize(rootRef.current);
    let lastClientX = (livePosRef.current?.x ?? 0) + boxSize / 2;
    let lastClientY = (livePosRef.current?.y ?? 0) + boxSize / 2;
    let lastTime = performance.now();

    const onMove = (e: PointerEvent) => {
      const now = performance.now();
      const dt = Math.max(8, now - lastTime);
      const vx = Math.max(-1, Math.min(1, ((e.clientX - lastClientX) / dt) * 1.4));
      const vy = Math.max(-1, Math.min(1, ((e.clientY - lastClientY) / dt) * 1.4));
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      lastTime = now;
      velocityRef.current = { vx, vy };
      const clamped = clampTalePosition(
        { x: e.clientX - boxSize / 2, y: e.clientY - boxSize / 2 },
        boxSize,
        viewportOf(),
      );
      applyDomPosition(clamped, boxSize);
    };

    const onDropDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (target?.closest('.kid-tale-tool')) return;
      e.preventDefault();
      e.stopPropagation();
      const next = clampTalePosition(
        { x: e.clientX - boxSize / 2, y: e.clientY - boxSize / 2 },
        boxSize,
        viewportOf(),
      );
      // Click chỉ tới khi nhả chuột: chặn để không đổi micro hay bấm nhầm nút nằm dưới ếch.
      swallowNextClick();
      commitPosition(next, boxSize);
      setMode('idle');
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation(); // Esc này chỉ huỷ di chuyển, không thoát chế độ tranh to của màn đọc.
        velocityRef.current = { vx: 0, vy: 0 };
        const prev = prevPosRef.current;
        if (prev) {
          applyDomPosition(prev, boxSize);
          setPos(prev);
          posRef.current = prev;
        } else {
          clearToDocked();
        }
        setMode('idle');
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const cur = livePosRef.current ?? posRef.current;
        if (cur) commitPosition(cur, boxSize);
        setMode('idle');
        return;
      }
      const delta: Record<string, [number, number]> = {
        ArrowLeft: [-KEY_NUDGE_PX, 0],
        ArrowRight: [KEY_NUDGE_PX, 0],
        ArrowUp: [0, -KEY_NUDGE_PX],
        ArrowDown: [0, KEY_NUDGE_PX],
      };
      const step = delta[e.key];
      if (!step) return;
      e.preventDefault();
      const cur = livePosRef.current ?? posRef.current ?? { x: 16, y: 16 };
      const next = clampTalePosition({ x: cur.x + step[0], y: cur.y + step[1] }, boxSize, viewportOf());
      applyDomPosition(next, boxSize);
      setPos(next);
      posRef.current = next;
    };

    // Đăng ký ở frame kế để không bắt nhầm chính cú click kích hoạt nút Di chuyển.
    let active = true;
    const armTimer = window.setTimeout(() => {
      if (!active) return;
      window.addEventListener('pointerdown', onDropDown, true);
    }, 0);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      active = false;
      window.clearTimeout(armTimer);
      window.removeEventListener('pointerdown', onDropDown, true);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('keydown', onKeyDown, true);
      velocityRef.current = { vx: 0, vy: 0 };
    };
  }, [applyDomPosition, clearToDocked, commitPosition, mode, rootRef]);

  const onDragPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (mode === 'carrying') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as Element | null;
    if (target?.closest('.kid-tale-tool')) return;

    const root = rootRef.current;
    if (!root) return;

    const startRect = root.getBoundingClientRect();
    const boxSize = Math.min(startRect.width, startRect.height) || DEFAULT_BOX_SIZE;
    const startX = e.clientX;
    const startY = e.clientY;
    const offsetX = e.clientX - startRect.left;
    const offsetY = e.clientY - startRect.top;
    const previous = posRef.current;
    prevPosRef.current = previous;

    let dragging = false;
    let lastClientX = startX;
    let lastClientY = startY;
    let lastTime = performance.now();

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey, true);
      velocityRef.current = { vx: 0, vy: 0 };
    };

    const onMove = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (!dragging) {
        if (dist <= DRAG_THRESHOLD_PX) return;
        dragging = true;
        suppressClickRef.current = true;
        const initial = clampTalePosition(
          { x: startRect.left, y: startRect.top },
          boxSize,
          viewportOf(),
        );
        applyDomPosition(initial, boxSize);
        setPos(initial);
        posRef.current = initial;
        setMode('dragging');
      }

      const now = performance.now();
      const dt = Math.max(8, now - lastTime);
      velocityRef.current = {
        vx: Math.max(-1, Math.min(1, ((ev.clientX - lastClientX) / dt) * 1.4)),
        vy: Math.max(-1, Math.min(1, ((ev.clientY - lastClientY) / dt) * 1.4)),
      };
      lastClientX = ev.clientX;
      lastClientY = ev.clientY;
      lastTime = now;

      const next = clampTalePosition(
        { x: ev.clientX - offsetX, y: ev.clientY - offsetY },
        boxSize,
        viewportOf(),
      );
      applyDomPosition(next, boxSize);
    };

    const onUp = () => {
      cleanup();
      if (!dragging) return;
      const finalPos = livePosRef.current ?? posRef.current;
      if (finalPos) commitPosition(finalPos, boxSize);
      setMode('idle');
      window.setTimeout(() => { suppressClickRef.current = false; }, 0);
    };

    const onCancel = () => {
      cleanup();
      if (!dragging) return;
      if (previous) {
        applyDomPosition(previous, boxSize);
        setPos(previous);
        posRef.current = previous;
      } else {
        clearToDocked();
      }
      setMode('idle');
      window.setTimeout(() => { suppressClickRef.current = false; }, 0);
    };

    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      if (dragging) {
        ev.stopPropagation();
        swallowNextClick(); // Chuột vẫn đang giữ: nhả ra không được tính là chạm vào ếch.
      }
      onCancel();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey, true);
  }, [applyDomPosition, clearToDocked, commitPosition, mode, rootRef]);

  const startCarry = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    if (mode === 'carrying') {
      const boxSize = currentBoxSize(root);
      const cur = livePosRef.current ?? posRef.current;
      if (cur) commitPosition(cur, boxSize);
      setMode('idle');
      return;
    }
    const rect = root.getBoundingClientRect();
    const boxSize = Math.min(rect.width, rect.height) || DEFAULT_BOX_SIZE;
    prevPosRef.current = posRef.current;
    const start = clampTalePosition({ x: rect.left, y: rect.top }, boxSize, viewportOf());
    applyDomPosition(start, boxSize);
    setPos(start);
    posRef.current = start;
    setMode('carrying');
  }, [applyDomPosition, commitPosition, mode, rootRef]);

  const resetPosition = useCallback(() => {
    prevPosRef.current = null;
    velocityRef.current = { vx: 0, vy: 0 };
    clearToDocked();
    setMode('idle');
    writeStoredPosition(null);
  }, [clearToDocked]);

  return {
    pos,
    floating: pos !== null,
    moving: mode !== 'idle',
    carrying: mode === 'carrying',
    side,
    vAlign,
    bubbleMaxW,
    velocityRef,
    suppressClickRef,
    onDragPointerDown,
    startCarry,
    resetPosition,
  };
}
