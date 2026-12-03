"use client";

import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from "react";
import { useRef, useState } from "react";

const MIN_WIDTH = 240;
const MAX_WIDTH = 480;
const ARROW_STEP = 24;
const OPEN_THRESHOLD = 8;
const COLLAPSE_THRESHOLD = 36;

export default function StoryDetailDock({ collapsed, onCollapsedChange, showDetails, children }: {
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  showDetails: boolean;
  children: ReactNode;
}) {
  const [width, setWidth] = useState(290);
  const [dragging, setDragging] = useState(false);
  const container = useRef<HTMLElement>(null);
  const drag = useRef<{ id: number; x: number; width: number; collapsed: boolean } | null>(null);

  const maxWidth = () => Math.min(MAX_WIDTH, Math.floor((container.current?.clientWidth ?? 1000) * 0.52));
  const resize = (next: number) => setWidth(Math.max(MIN_WIDTH, Math.min(maxWidth(), next)));

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || drag.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, width: Math.min(width, maxWidth()), collapsed };
    setDragging(true);
  };

  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    const offset = start.x - event.clientX;
    if (start.collapsed && offset < OPEN_THRESHOLD) return;
    if (start.collapsed) onCollapsedChange(false);
    resize((start.collapsed ? MIN_WIDTH : start.width) + offset);
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    drag.current = null;
    setDragging(false);
    if (event.type !== "pointerup") return;

    const offset = start.x - event.clientX;
    if (start.collapsed ? offset < OPEN_THRESHOLD : start.width + offset < MIN_WIDTH - COLLAPSE_THRESHOLD) {
      setWidth(start.width);
      onCollapsedChange(true);
    }
  };

  const resizeWithKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = Math.min(width, maxWidth());
    switch (event.key) {
      case "Home":
        onCollapsedChange(true);
        break;
      case "End":
        onCollapsedChange(false);
        resize(maxWidth());
        break;
      case "ArrowLeft":
        onCollapsedChange(false);
        if (!collapsed) resize(current + ARROW_STEP);
        break;
      case "ArrowRight":
        if (current <= MIN_WIDTH) onCollapsedChange(true);
        else if (!collapsed) resize(current - ARROW_STEP);
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  return (
    <section ref={container} className="ws dock lib story-detail-dock" data-aside={showDetails && collapsed ? "collapsed" : undefined}
      data-details={showDetails || undefined} data-resizing={dragging || undefined}
      style={{ "--story-detail-width": `${width}px` } as CSSProperties}>
      {children}
      {showDetails && <div className="story-detail-handle" role="separator" aria-label="Điều chỉnh độ rộng khung Chi tiết" title="Kéo để điều chỉnh khung Chi tiết"
        aria-orientation="vertical" aria-valuemin={52} aria-valuemax={MAX_WIDTH} aria-valuenow={collapsed ? 52 : width}
        tabIndex={0} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag}
        onPointerCancel={endDrag} onLostPointerCapture={endDrag} onKeyDown={resizeWithKeys} />}
    </section>
  );
}
