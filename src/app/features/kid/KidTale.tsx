'use client';

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import { CloudOff, Ear, MessageCircle, Mic, MicOff, Moon, Move, RotateCcw, Sparkles } from 'lucide-react';
import Frog3DAssistant from './Frog3DAssistant';
import { useTalePosition } from './useTalePosition';
import type { TaleState, TaleStatus } from './wakeCalls';

const LOOKS: Record<TaleState, { icon: typeof Mic }> = {
  ready: { icon: Mic },
  hearing: { icon: Ear },
  thinking: { icon: Sparkles },
  talking: { icon: MessageCircle },
  starting: { icon: Mic },
  resting: { icon: Moon },
  off: { icon: MicOff },
  trouble: { icon: CloudOff },
};

const ACTIVE_STATES: ReadonlySet<TaleState> = new Set(['hearing', 'thinking', 'talking']);
const SLEEP_STATES: ReadonlySet<TaleState> = new Set(['resting', 'off']);
const WAKE_STATES: ReadonlySet<TaleState> = new Set(['ready', 'starting']);

/**
 * Biểu tượng trợ lý ếch 3D Tale trong màn đọc: cho bé thấy người kể đang nghe,
 * nghĩ, nói hay nghỉ với hiệu ứng khi được kích hoạt; chạm vào để tắt hoặc bật micro.
 * Có thể kéo thả hoặc bấm "Di chuyển" rồi rê chuột để đặt ở bất kỳ đâu trên màn hình.
 */
export default function KidTale({
  status,
  on,
  canToggle,
  onToggle,
  levelRef,
  children,
}: {
  status: TaleStatus;
  on: boolean;
  canToggle: boolean;
  onToggle: () => void;
  levelRef?: RefObject<number>;
  /** Lời thoại / phản hồi và các lựa chọn đi kèm nhân vật ếch khi di chuyển. */
  children?: ReactNode;
}) {
  const { icon: Icon } = LOOKS[status.state];
  const isActive = ACTIVE_STATES.has(status.state);
  const isSleeping = SLEEP_STATES.has(status.state);
  const showWave = status.state === 'hearing' || status.state === 'talking';

  const rootRef = useRef<HTMLDivElement>(null);
  const {
    pos,
    floating,
    moving,
    carrying,
    side,
    vAlign,
    bubbleMaxW,
    velocityRef,
    suppressClickRef,
    onDragPointerDown,
    startCarry,
    resetPosition,
  } = useTalePosition(rootRef);

  const prevStateRef = useRef<TaleState>(status.state);
  const [activationSeq, setActivationSeq] = useState(0);
  const [pointer, setPointer] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    const prev = prevStateRef.current;
    prevStateRef.current = status.state;
    if (prev === status.state) return;
    const enteringActive = ACTIVE_STATES.has(status.state);
    const wakingUp = SLEEP_STATES.has(prev) && WAKE_STATES.has(status.state);
    if (enteringActive || wakingUp) {
      setActivationSeq((seq) => seq + 1);
    }
  }, [status.state]);

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width / 2)));
    const y = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height / 2)));
    setPointer({ x, y });
  };

  const handlePointerLeave = () => {
    setPointer({ x: 0, y: 0 });
  };

  const rootStyle = pos
    ? ({
        '--tale-x': `${pos.x}px`,
        '--tale-y': `${pos.y}px`,
        ...(bubbleMaxW !== null ? { '--tale-bubble-max-w': `${bubbleMaxW}px` } : {}),
      } as CSSProperties)
    : undefined;

  return (
    <div
      ref={rootRef}
      className={`kid-tale${floating ? ' is-floating' : ''}${moving ? ' is-moving' : ''}${carrying ? ' is-carrying' : ''}`}
      data-state={status.state}
      data-active={isActive ? 'true' : 'false'}
      data-floating={floating ? 'true' : 'false'}
      data-moving={moving ? 'true' : 'false'}
      data-side={side}
      data-valign={vAlign}
      style={rootStyle}
    >
      <div
        className="kid-tale-drag"
        onPointerDown={onDragPointerDown}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        <button
          type="button"
          className="kid-tale-face"
          aria-label="Micro của Tale"
          aria-pressed={on}
          disabled={!canToggle}
          title={on ? 'Chạm để Tale ngủ (tắt micro) hoặc kéo để di chuyển' : 'Chạm để gọi Tale dậy (bật micro) hoặc kéo để di chuyển'}
          onClick={() => {
            if (suppressClickRef.current || carrying) return;
            onToggle();
          }}
        >
          <span className="kid-tale-aura" aria-hidden="true">
            <span className="kid-tale-ring r1" />
            <span className="kid-tale-ring r2" />
            {activationSeq > 0 && <span key={activationSeq} className="kid-tale-burst" />}
          </span>
          <span className="kid-tale-stage" aria-hidden="true">
            <Frog3DAssistant
              state={status.state}
              activationSeq={activationSeq}
              levelRef={levelRef}
              pointer={pointer}
              moving={moving}
              velocityRef={velocityRef}
            />
          </span>
          {isSleeping && (
            <span className="kid-tale-zzz" aria-hidden="true">
              <span className="z1">z</span>
              <span className="z2">Z</span>
            </span>
          )}
          <span className={`kid-tale-badge${showWave ? ' is-wave' : ''}`} aria-hidden="true">
            {showWave ? (
              <span className="kid-tale-wave">
                <span />
                <span />
                <span />
              </span>
            ) : (
              <Icon />
            )}
          </span>
        </button>

        <div className="kid-tale-tools">
          <button
            type="button"
            className="kid-tale-tool"
            aria-label="Di chuyển Tale"
            aria-pressed={carrying}
            title={carrying ? 'Bấm để đặt Tale tại đây (Esc để huỷ)' : 'Bấm rồi di chuột để đặt Tale ở vị trí bất kỳ (hoặc kéo thả)'}
            onClick={(e) => {
              e.stopPropagation();
              startCarry();
            }}
          >
            <Move aria-hidden="true" />
          </button>
          {floating && !carrying && (
            <button
              type="button"
              className="kid-tale-tool"
              aria-label="Đưa Tale về chỗ cũ"
              title="Đưa Tale về vị trí mặc định"
              onClick={(e) => {
                e.stopPropagation();
                resetPosition();
              }}
            >
              <RotateCcw aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <div className="kid-tale-dialog">
        <p className="kid-tale-say" role="status">
          {carrying ? 'Di chuột đến nơi muốn đặt rồi bấm nhé' : status.text}
        </p>
        {children}
      </div>
    </div>
  );
}
