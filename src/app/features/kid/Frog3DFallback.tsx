'use client';

import { useId } from 'react';
import type { TaleState } from './wakeCalls';

/**
 * Ảnh dự phòng ếch 3D đổ bóng (SVG): hiện ngay khi SSR, lúc đang tải WebGL
 * hoặc khi thiết bị không hỗ trợ WebGL.
 */
export default function Frog3DFallback({ state, hidden = false }: { state: TaleState; hidden?: boolean }) {
  const uid = useId().replace(/:/g, '');
  const bodyGrad = `${uid}-body`;
  const bellyGrad = `${uid}-belly`;
  const padGrad = `${uid}-pad`;
  const eyeDomeGrad = `${uid}-dome`;
  const scleraGrad = `${uid}-sclera`;
  const blushGrad = `${uid}-blush`;
  const sheenGrad = `${uid}-sheen`;

  const asleep = state === 'resting' || state === 'off';
  const active = state === 'hearing' || state === 'talking';
  const thinking = state === 'thinking';
  const trouble = state === 'trouble';
  const pupilShift = thinking ? { x: 2.2, y: -2.2 } : { x: 0, y: 0 };

  return (
    <svg
      className={`kid-tale-fallback${hidden ? ' is-hidden' : ''}`}
      viewBox="0 0 120 120"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={bodyGrad} cx="38%" cy="30%" r="68%">
          <stop offset="0%" stopColor="#a7e272" />
          <stop offset="55%" stopColor="#7cc455" />
          <stop offset="100%" stopColor="#4b7b37" />
        </radialGradient>
        <radialGradient id={eyeDomeGrad} cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#b0e87b" />
          <stop offset="60%" stopColor="#7cc455" />
          <stop offset="100%" stopColor="#4b7b37" />
        </radialGradient>
        <radialGradient id={bellyGrad} cx="50%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#f8f3c6" />
          <stop offset="68%" stopColor="#e6df9d" />
          <stop offset="100%" stopColor="#c4bc74" />
        </radialGradient>
        <radialGradient id={padGrad} cx="42%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#61b87a" />
          <stop offset="70%" stopColor="#328a56" />
          <stop offset="100%" stopColor="#1e5e39" />
        </radialGradient>
        <radialGradient id={scleraGrad} cx="38%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="75%" stopColor="#f2f2ec" />
          <stop offset="100%" stopColor="#cfd3cb" />
        </radialGradient>
        <radialGradient id={blushGrad} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#f497ad" stopOpacity={active ? '0.92' : '0.45'} />
          <stop offset="100%" stopColor="#f497ad" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={sheenGrad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Lá sen tròn có khía + bóng nhẹ */}
      <ellipse cx="60" cy="96" rx="44" ry="13" fill="#173826" opacity="0.22" />
      <path
        d="M60 80 C84 80 102 86 102 93 C102 100 83 106 60 106 C37 106 18 100 18 93 C18 89 24 85 33 83 L55 92 L41 81.5 C47 80.5 53 80 60 80 Z"
        fill={`url(#${padGrad})`}
      />
      {/* Búp sen nhỏ */}
      <g transform="translate(88 79)">
        <ellipse cx="0" cy="4" rx="5.5" ry="7.5" fill="#f08aa8" transform="rotate(-18)" />
        <ellipse cx="3" cy="4" rx="5.5" ry="7.5" fill="#f6a9c4" transform="rotate(20)" />
        <ellipse cx="1.5" cy="2.5" rx="4.5" ry="8" fill="#ffd1e0" />
      </g>

      {/* Thân & đầu ếch 3D */}
      <g transform={asleep ? 'translate(0 3)' : undefined}>
        <ellipse cx="60" cy="68" rx="34" ry="27" fill={`url(#${bodyGrad})`} />
        <ellipse cx="60" cy="73" rx="26" ry="20" fill={`url(#${bellyGrad})`} />
        <ellipse cx="52" cy="51" rx="16" ry="6" fill={`url(#${sheenGrad})`} transform="rotate(-12 52 51)" />

        {/* Hai tay ngắn */}
        <path d="M31 74 C27 81 29 88 36 88" fill="none" stroke="#5da340" strokeWidth="8.5" strokeLinecap="round" />
        <path
          d={state === 'talking' ? 'M89 72 C98 64 100 54 96 48' : 'M89 74 C93 81 91 88 84 88'}
          fill="none"
          stroke="#5da340"
          strokeWidth="8.5"
          strokeLinecap="round"
        />

        {/* Hai mắt lồi 3D */}
        {[{ cx: 40, cy: 42 }, { cx: 80, cy: 42 }].map((eye) => (
          <g key={eye.cx}>
            <circle cx={eye.cx} cy={eye.cy} r="15.5" fill={`url(#${eyeDomeGrad})`} />
            {asleep ? (
              <>
                <circle cx={eye.cx} cy={eye.cy + 1} r="11.2" fill={`url(#${bodyGrad})`} />
                <path
                  d={`M${eye.cx - 8} ${eye.cy + 1.5} Q${eye.cx} ${eye.cy + 7.5} ${eye.cx + 8} ${eye.cy + 1.5}`}
                  fill="none"
                  stroke="#2f3d2a"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
              </>
            ) : (
              <>
                <circle cx={eye.cx} cy={eye.cy} r="11.2" fill={`url(#${scleraGrad})`} />
                <circle cx={eye.cx + pupilShift.x} cy={eye.cy + pupilShift.y} r="7.4" fill="#262626" />
                <circle cx={eye.cx + pupilShift.x - 2.6} cy={eye.cy + pupilShift.y - 2.8} r="2.7" fill="#ffffff" />
                <circle cx={eye.cx + pupilShift.x + 2.8} cy={eye.cy + pupilShift.y + 2.4} r="1.2" fill="#ffffff" opacity="0.85" />
              </>
            )}
          </g>
        ))}

        {/* Lỗ mũi */}
        <ellipse cx="55" cy="56" rx="2.1" ry="1.8" fill="#4b7b37" />
        <ellipse cx="65" cy="56" rx="2.1" ry="1.8" fill="#4b7b37" />

        {/* Má hồng */}
        <ellipse cx="35" cy="69" rx="9" ry="5.5" fill={`url(#${blushGrad})`} />
        <ellipse cx="85" cy="69" rx="9" ry="5.5" fill={`url(#${blushGrad})`} />

        {/* Miệng theo trạng thái */}
        {active ? (
          <g>
            <path d="M48 67 Q60 70 72 67 Q71 80 60 81 Q49 80 48 67 Z" fill="#3a2a2d" />
            <ellipse cx="60" cy="76.5" rx="7" ry="3.8" fill="#e87385" />
          </g>
        ) : thinking || trouble ? (
          <ellipse cx="60" cy="71" rx="4.5" ry="5.2" fill="#3a2a2d" />
        ) : (
          <path
            d={asleep ? 'M53 69 Q60 73.5 67 69' : 'M48 68 Q60 78 72 68'}
            fill="none"
            stroke="#2f3d2a"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        )}
      </g>
    </svg>
  );
}
