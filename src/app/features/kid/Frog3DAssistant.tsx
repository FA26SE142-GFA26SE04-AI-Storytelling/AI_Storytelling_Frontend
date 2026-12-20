'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { prefersReducedMotion } from '@/app/lib/motion';
import Frog3DFallback from './Frog3DFallback';
import type { Frog3DController } from './frog3dScene';
import type { TaleVelocity } from './useTalePosition';
import type { TaleState } from './wakeCalls';

type Props = {
  state: TaleState;
  activationSeq: number;
  levelRef?: RefObject<number>;
  pointer?: { x: number; y: number };
  moving?: boolean;
  velocityRef?: RefObject<TaleVelocity>;
};

/**
 * Khung bọc nhân vật ếch 3D (WebGL Three.js tải động, không chạy trên SSR).
 * Hiện SVG đổ bóng 3D tức thì trong khi tải hoặc khi thiết bị không hỗ trợ WebGL.
 */
export default function Frog3DAssistant({ state, activationSeq, levelRef, pointer, moving = false, velocityRef }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<Frog3DController | null>(null);
  const latestStateRef = useRef<TaleState>(state);
  const latestLevelRef = useRef<RefObject<number> | undefined>(levelRef);
  const latestVelocityRef = useRef<RefObject<TaleVelocity> | undefined>(velocityRef);
  const [webglReady, setWebglReady] = useState(false);

  useEffect(() => { latestStateRef.current = state; }, [state]);
  useEffect(() => { latestLevelRef.current = levelRef; }, [levelRef]);
  useEffect(() => { latestVelocityRef.current = velocityRef; }, [velocityRef]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    let cancelled = false;
    let observer: ResizeObserver | null = null;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');

    const onMotionChange = () => {
      controllerRef.current?.setReducedMotion(mq.matches);
    };

    // Thiết bị thu hồi WebGL thì hiện lại SVG; có lại thì vẽ lại khung hình rồi về 3D.
    const onContextLost = () => setWebglReady(false);
    const onContextRestored = () => {
      if (!controllerRef.current) return;
      const rect = wrap.getBoundingClientRect();
      controllerRef.current.setSize(rect.width, rect.height);
      setWebglReady(true);
    };

    void import('./frog3dScene').then(({ mountFrog3D }) => {
      if (cancelled) return;
      const ctrl = mountFrog3D(canvas, latestStateRef.current, {
        reducedMotion: prefersReducedMotion(),
        getAudioLevel: () => latestLevelRef.current?.current ?? 0,
        getMoveVelocity: () => latestVelocityRef.current?.current ?? { vx: 0, vy: 0 },
      });
      if (!ctrl) return;
      controllerRef.current = ctrl;

      const rect = wrap.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) ctrl.setSize(rect.width, rect.height);

      observer = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        ctrl.setSize(entry.contentRect.width, entry.contentRect.height);
      });
      observer.observe(wrap);
      mq.addEventListener('change', onMotionChange);
      // Gắn sau three.js để nó dựng lại xong tài nguyên rồi mới vẽ.
      canvas.addEventListener('webglcontextlost', onContextLost);
      canvas.addEventListener('webglcontextrestored', onContextRestored);
      setWebglReady(true);
    }).catch(() => {
      // Giữ SVG 3D dự phòng nếu tải mô-đun thất bại.
    });

    return () => {
      cancelled = true;
      mq.removeEventListener('change', onMotionChange);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      observer?.disconnect();
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.setState(state);
  }, [state]);

  useEffect(() => {
    if (activationSeq > 0) controllerRef.current?.triggerActivation();
  }, [activationSeq]);

  useEffect(() => {
    controllerRef.current?.setPointer(pointer?.x ?? 0, pointer?.y ?? 0);
  }, [pointer?.x, pointer?.y]);

  useEffect(() => {
    controllerRef.current?.setMoving(moving);
  }, [moving]);

  return (
    <div ref={wrapRef} className="kid-tale-3d" aria-hidden="true">
      <Frog3DFallback state={state} hidden={webglReady} />
      <canvas ref={canvasRef} className={`kid-tale-canvas${webglReady ? ' is-ready' : ''}`} />
    </div>
  );
}
