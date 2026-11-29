'use client';
import type { ReadAloudResult } from '@/app/types/childReading';
import { Caption } from '@/app/features/kid/ChildReaderCaption';
import type { ClipId, Kit } from './kit';

/**
 * Câu có chữ sáng theo giọng đọc (đoạn tiếng có cùng id đang phát) hoặc tô màu từng chữ sau khi bé đọc to
 * (xanh: nghe rõ, vàng: đọc lại) — dùng lại Caption của màn đọc.
 */
export default function Spoken({ kit, id, text, result = null, className }: { kit: Kit; id: ClipId; text: string; result?: ReadAloudResult | null; className?: string }) {
  const reading = kit.word?.id === id ? kit.word : null;
  return <div className={`kid-spoken${className ? ` ${className}` : ''}`} data-reading={kit.reading === id || undefined}>
    <Caption text={text} part={null} result={result} segment={null} segmentStart={0} reading={reading} />
  </div>;
}
