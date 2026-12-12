'use client';

import { CloudOff, Ear, MessageCircle, Mic, MicOff, Moon, Sparkles } from 'lucide-react';
import Frog, { type FrogMood } from '@/app/components/brand/Frog';
import type { TaleState, TaleStatus } from './wakeCalls';

const LOOKS: Record<TaleState, { mood: FrogMood; icon: typeof Mic }> = {
  ready: { mood: 'smile', icon: Mic },
  hearing: { mood: 'happy', icon: Ear },
  thinking: { mood: 'think', icon: Sparkles },
  talking: { mood: 'happy', icon: MessageCircle },
  starting: { mood: 'idle', icon: Mic },
  resting: { mood: 'sleep', icon: Moon },
  off: { mood: 'sleep', icon: MicOff },
  trouble: { mood: 'idle', icon: CloudOff },
};

/** Biểu tượng Tale trong màn đọc: cho bé thấy người kể đang nghe, nghĩ, nói hay nghỉ; chạm vào để tắt hoặc bật micro. */
export default function KidTale({ status, on, canToggle, onToggle }: {
  status: TaleStatus; on: boolean; canToggle: boolean; onToggle: () => void;
}) {
  const { mood, icon: Icon } = LOOKS[status.state];
  return (
    <div className="kid-tale" data-state={status.state}>
      <button type="button" className="kid-tale-face" aria-label="Micro của Tale" aria-pressed={on} disabled={!canToggle}
        title={on ? 'Chạm để Tale ngủ (tắt micro)' : 'Chạm để gọi Tale dậy (bật micro)'} onClick={onToggle}>
        <span aria-hidden="true"><Frog variant="face" size={64} mood={mood} /></span>
        <span className="kid-tale-badge" aria-hidden="true"><Icon /></span>
      </button>
      <p className="kid-tale-say" role="status">{status.text}</p>
    </div>
  );
}
