'use client';
import { useState } from 'react';
import type { InteractionCard, ListeningPlacement } from '@/app/types/childReading';
import { useDragDrop } from './useDragDrop';
import type { Kit } from './kit';

/** Thẻ → ô (slotKey). */
export type Assign = Record<number, string>;

/** Đặt thẻ vào ô; ô chỉ chứa một thẻ (single) thì thẻ cũ (chưa khoá) về chỗ chọn. Thẻ đã khoá hoặc ô có thẻ khoá thì không đổi. */
export function putCard(assign: Assign, card: number, key: string, locked: number[], single: boolean): Assign {
  if (locked.includes(card)) return assign;
  const holder = single ? Object.entries(assign).find(([id, k]) => k === key && Number(id) !== card) : undefined;
  if (holder && locked.includes(Number(holder[0]))) return assign;
  const next = { ...assign, [card]: key };
  if (holder) delete next[Number(holder[0])];
  return next;
}

/**
 * Sau khi chấm (tuổi 10): thẻ đúng giữ nguyên và khoá (lần thử 2 Backend bắt giữ nguyên thẻ/ô đã đúng, không thì 400),
 * thẻ chưa đúng về chỗ chọn; hết lượt thì xếp theo modelPlacements và khoá hết.
 */
export function regrade(assign: Assign, okCards: number[], model?: ListeningPlacement[] | null): { assign: Assign; locked: number[] } {
  if (model?.length) return { assign: Object.fromEntries(model.map(p => [p.cardOptionId, p.slotKey ?? ''])), locked: model.map(p => p.cardOptionId) };
  return { assign: Object.fromEntries(Object.entries(assign).filter(([id]) => okCards.includes(Number(id)))), locked: okCards };
}

export const toPlacements = (assign: Assign): ListeningPlacement[] =>
  Object.entries(assign).map(([id, slotKey]) => ({ edgeIndex: 0, cardOptionId: Number(id), slotKey }));

/**
 * Trạng thái chung của các loại xếp thẻ tuổi 10: thẻ ở ô nào, thẻ nào đã khoá, kéo thả (hoặc chạm thẻ rồi chạm ô).
 * Chạm thẻ đã đặt (chưa khoá) thì thẻ về chỗ chọn.
 */
export function useBoard(kit: Kit, single: boolean, done: boolean) {
  const [assign, setAssign] = useState<Assign>({});
  const [locked, setLocked] = useState<number[]>([]);
  const put = (card: number, key: string) => setAssign(a => putCard(a, card, key, locked, single));
  const dd = useDragDrop({
    disabled: kit.busy || done,
    onDrop: (id, key) => put(id, key),
    onTap: id => {
      const key = assign[id];
      if (key == null || locked.includes(id)) return;
      // Đang cầm một thẻ khác thì chạm thẻ đã đặt là chạm ô chứa nó (cột nhiều thẻ không còn chỗ trống để chạm).
      if (dd.selected != null && dd.selected !== id) dd.slot(key).onClick();
      else setAssign(a => { const n = { ...a }; delete n[id]; return n; });
      return true;
    },
  });
  const at = (key: string) => Object.entries(assign).filter(([, k]) => k === key).map(([id]) => Number(id));
  const apply = (okCards: number[], model?: ListeningPlacement[] | null) => {
    const r = regrade(assign, okCards, model);
    setAssign(r.assign); setLocked(r.locked);
  };
  return { assign, setAssign, locked, dd, at, apply };
}

type Board = ReturnType<typeof useBoard>;

/** Một thẻ chữ (có thể kéo); state: ok (đúng, sáng xanh), info (xếp mẫu / cần xem lại). */
export function BoardCard({ kit, board, card, state, done }: { kit: Kit; board: Board; card: InteractionCard; state?: 'ok' | 'info'; done: boolean }) {
  const fixed = done || board.locked.includes(card.id);
  return <button type="button" className="kid-card" data-id={card.id} data-state={state} disabled={fixed}
    data-reading={kit.reading === card.id || undefined} aria-label={card.text} {...board.dd.card(card.id)}>
    <span className="kid-card-text">{card.text}</span>
  </button>;
}

/** Thẻ chưa đặt vào ô nào. */
export function Pool({ kit, board, cards, done }: { kit: Kit; board: Board; cards: InteractionCard[]; done: boolean }) {
  const left = cards.filter(c => board.assign[c.id] == null);
  if (!left.length || done) return null;
  return <div className="kid-pool">{left.map(c => <BoardCard key={c.id} kit={kit} board={board} card={c} done={done} />)}</div>;
}
