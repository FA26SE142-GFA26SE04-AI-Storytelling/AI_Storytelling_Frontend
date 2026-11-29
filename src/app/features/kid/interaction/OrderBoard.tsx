'use client';
import SafeImage from '@/app/components/SafeImage';
import { placeCard, type Kit } from './kit';
import { useDragDrop } from './useDragDrop';

export type BoardCard = { id: number; text: string; imageUrl?: string | null; audioUrl?: string | null };

/**
 * Thẻ xáo trộn ở dưới, các ô theo thứ tự ở trên (Sắp xếp thẻ tranh, Ghép từ thành câu). Kéo thẻ vào đúng ô, hoặc chạm thẻ theo
 * thứ tự (thẻ đọc to rồi vào ô trống đầu tiên, như câu hướng dẫn "chạm vào các thẻ theo đúng thứ tự"); chạm thẻ đã đặt thì
 * thẻ về chỗ cũ. Bàn phím: Enter/Space trên thẻ. state = ok: các ô sáng xanh.
 */
export default function OrderBoard({ kit, cards, slots, onSlots, locked, state, numbered, pics }: {
  kit: Kit; cards: BoardCard[]; slots: (number | null)[]; onSlots: (next: (number | null)[]) => void;
  locked: boolean; state?: 'ok' | null; numbered?: boolean; pics?: boolean;
}) {
  const byId = (id: number) => cards.find(c => c.id === id);
  const dd = useDragDrop({
    disabled: locked,
    onDrop: (id, key) => onSlots(placeCard(slots, id, Number(key))),
    onTap: id => {
      if (slots.includes(id)) { onSlots(slots.map(v => v === id ? null : v)); return true; }
      void kit.play([{ url: byId(id)?.audioUrl, id }]);
      const free = slots.indexOf(null);
      if (free >= 0) onSlots(placeCard(slots, id, free));
      return true;
    },
  });
  const face = (c: BoardCard) => <>
    {pics && <SafeImage src={c.imageUrl} alt="" draggable={false} />}
    <span className="kid-card-text">{c.text}</span>
  </>;
  const cardButton = (c: BoardCard) => <button key={c.id} type="button" className={`kid-card${pics ? ' pic' : ''}`} disabled={locked}
    data-reading={kit.reading === c.id || undefined} aria-label={c.text} {...dd.card(c.id)}>{face(c)}</button>;

  return <div className="kid-board" data-drop-root="">
    <div className={`kid-slots${pics ? ' pics' : ''}`} data-state={state ?? undefined}>
      {slots.map((id, i) => {
        const c = id == null ? null : byId(id);
        return <div key={i} className="kid-slot" {...dd.slot(String(i))}>
          {numbered && <span className="kid-slot-no display" aria-hidden="true">{i + 1}</span>}
          {c ? cardButton(c) : <button type="button" className="kid-slot-empty" disabled={locked} aria-label={`Ô ${i + 1}`} />}
        </div>;
      })}
    </div>
    {cards.some(c => !slots.includes(c.id)) && <div className={`kid-pool${pics ? ' pics' : ''}`}>
      {cards.filter(c => !slots.includes(c.id)).map(cardButton)}
    </div>}
  </div>;
}
