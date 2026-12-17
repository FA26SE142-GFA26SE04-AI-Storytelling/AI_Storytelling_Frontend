'use client';

import { Sparkles, Volume2 } from 'lucide-react';
import type { NarrationMode } from '@/app/types/aiStory';

export function narrationModeField(mode: NarrationMode = 'standard'): { narrationMode?: 'directed' } {
  return mode === 'directed' ? { narrationMode: 'directed' } : {};
}

export default function NarrationModePicker({
  value,
  disabled = false,
  onChange,
}: {
  value: NarrationMode;
  disabled?: boolean;
  onChange: (next: NarrationMode) => void;
}) {
  return (
    <div style={{ marginTop: 10 }}>
      <p className="sub" style={{ marginBottom: 6 }}>Chế độ giọng kể</p>
      <div className="seg" role="radiogroup" aria-label="Chế độ giọng kể" style={{ maxWidth: 420 }}>
        <button
          type="button"
          role="radio"
          aria-checked={value === 'standard'}
          className={value === 'standard' ? 'on' : ''}
          disabled={disabled}
          onClick={() => onChange('standard')}
          title="1 giọng kể tự nhiên, nhanh và ổn định"
        >
          <Volume2 className="ic" aria-hidden />Giọng kể chuẩn
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={value === 'directed'}
          className={value === 'directed' ? 'on' : ''}
          disabled={disabled}
          onClick={() => onChange('directed')}
          title="AI phân tích cảm xúc, nhịp kể, chỗ ngừng và từ nhấn cho từng đoạn"
        >
          <Sparkles className="ic" aria-hidden />Đạo diễn giọng kể AI
        </button>
      </div>
    </div>
  );
}
