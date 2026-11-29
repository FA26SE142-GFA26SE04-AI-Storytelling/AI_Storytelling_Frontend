'use client';
import { useRef, useState, type PointerEvent } from 'react';

/** Kéo quá chừng này (px) mới tính là kéo; ít hơn là chạm. */
const DRAG_PX = 8;

/** Ô thả ([data-drop]) nằm dưới điểm (x, y) trong cùng vùng [data-drop-root]. */
function slotAt(from: Element, x: number, y: number): HTMLElement | null {
  const root = from.closest('[data-drop-root]') ?? document;
  for (const el of root.querySelectorAll<HTMLElement>('[data-drop]')) {
    const r = el.getBoundingClientRect();
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return el;
  }
  return null;
}

/**
 * Kéo thả bằng pointer events (chuột + cảm ứng). Không kéo được thì chạm-chọn thẻ rồi chạm ô; bàn phím: Enter/Space trên thẻ
 * rồi trên ô (thẻ và ô đều là button). Chạm thẻ thì chọn/bỏ chọn, trừ khi onTap đã xử lý.
 */
export function useDragDrop({ onDrop, onTap, disabled }: { onDrop: (id: number, slot: string) => void; /** Trả true nếu đã tự xử lý cú chạm (không chọn thẻ). */ onTap?: (id: number) => boolean | void; disabled?: boolean }) {
  const [selected, setSelected] = useState<number | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean; over: HTMLElement | null } | null>(null);
  /** Vừa kéo xong: bỏ qua cú click trình duyệt bắn ra sau pointerup. */
  const dragged = useRef(false);
  const tap = (id: number) => { if (!onTap?.(id)) setSelected(v => v === id ? null : id); };

  const card = (id: number) => ({
    'data-selected': selected === id || undefined,
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (disabled || e.button > 0) return;
      drag.current = { id, x: e.clientX, y: e.clientY, moved: false, over: null };
      dragged.current = false;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d || d.id !== id) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) < DRAG_PX) return;
      d.moved = true;
      e.currentTarget.classList.add('is-dragging');
      e.currentTarget.style.transform = `translate(${dx}px, ${dy}px)`;
      const over = slotAt(e.currentTarget, e.clientX, e.clientY);
      if (over !== d.over) { d.over?.classList.remove('is-over'); over?.classList.add('is-over'); d.over = over; }
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      const d = drag.current;
      drag.current = null;
      if (!d || d.id !== id) return;
      e.currentTarget.classList.remove('is-dragging');
      e.currentTarget.style.transform = '';
      d.over?.classList.remove('is-over');
      if (!d.moved) return;
      dragged.current = true;
      setTimeout(() => { dragged.current = false; });   // trình duyệt không bắn click (thả ngoài thẻ) thì cũng không nuốt cú chạm sau
      const slot = slotAt(e.currentTarget, e.clientX, e.clientY)?.dataset.drop;
      if (slot != null) { setSelected(null); onDrop(id, slot); }
    },
    onPointerCancel: (e: PointerEvent<HTMLElement>) => {
      drag.current?.over?.classList.remove('is-over');
      drag.current = null;
      e.currentTarget.classList.remove('is-dragging');
      e.currentTarget.style.transform = '';
    },
    onClick: (e: { stopPropagation: () => void }) => {
      e.stopPropagation();   // thẻ nằm trong ô: chạm thẻ không tính là chạm ô
      if (dragged.current) { dragged.current = false; return; }
      if (!disabled) tap(id);
    },
  });
  const slot = (key: string) => ({
    'data-drop': key,
    'data-armed': selected != null || undefined,
    onClick: () => { if (selected == null || disabled) return; const id = selected; setSelected(null); onDrop(id, key); },
  });
  return { card, slot, selected, setSelected };
}
