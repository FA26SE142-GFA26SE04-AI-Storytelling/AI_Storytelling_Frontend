import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import type { SubscriptionPlanDto } from '@/app/types/backendContracts';
import PlanArt from './PlanArt';
import { quote, suggestedQuantities } from './addOnPrice';
import { addOnKind, addOnTitle } from './addOnText';

const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

/** Chữ và số lượt mỗi đơn vị của các gói cho mua nhiều. */
const SOLD = {
  ai: { unit: 'truyện', what: 'truyện AI', size: (plan: SubscriptionPlanDto) => plan.aiCredits },
  reads: { unit: 'lượt', what: 'lượt đọc', size: (plan: SubscriptionPlanDto) => plan.addOnBenefits?.libraryStories ?? 0 },
  submits: { unit: 'lượt', what: 'lượt gửi duyệt', size: (plan: SubscriptionPlanDto) => plan.submitCredits ?? 0 },
};

/** Hết lượt AI thì vẫn chưa chia sẻ được truyện mới, nên phải nói trước khi mua. */
const SUBMITS_NOTE = 'Mỗi lượt gửi một truyện cho kiểm duyệt viên. Tranh và giọng đọc tính riêng 1 lượt AI.';
const SUBMITS_NO_PROMISE = 'Mua thêm lượt không giúp truyện hoặc đơn nhận thu nhập được duyệt.';

type Props = {
  plan: SubscriptionPlanDto;
  /** Lý do chưa mua được, hiện thay cho phần chọn và nút; null = mua được. */
  reason: string | null;
  busy: boolean;
  /** Chữ trên nút khi gói chỉ bán từng đơn vị. */
  label: string;
  onBuy: (plan: SubscriptionPlanDto, quantity: number) => void;
};

/** Thẻ một gói bổ sung. Gói cho mua nhiều thì có mức gợi ý, nút cộng trừ và tổng tiền. */
export default function AddOnCard({ plan, reason, busy, label, onBuy }: Props) {
  const [picked, setPicked] = useState(1);
  const kind = addOnKind(plan);
  const max = plan.maxQuantity ?? 1;
  const thumb = <div className="pp-thumb"><PlanArt kind={`add-${kind}`} /></div>;

  if (reason || max <= 1 || kind === 'other') {
    const title = addOnTitle(plan);
    return <li className="pp-addon">
      {thumb}
      <div>
        <h5>{title}</h5>
        <b className="pp-addon-price">{money(plan.priceVnd)}</b>
        {plan.aiCreditsValidDays ? <small>Lượt AI dùng trong {plan.aiCreditsValidDays} ngày</small> : null}
        {plan.submitCreditsValidDays ? <small>Lượt gửi duyệt dùng trong {plan.submitCreditsValidDays} ngày</small> : null}
        {!reason && kind === 'submits' && <small>{SUBMITS_NOTE}</small>}
        {reason && <span className="pp-reason">{reason}</span>}
      </div>
      {!reason && <button type="button" className="btn btn-gold" aria-label={`${label}: ${title}, ${money(plan.priceVnd)}`} disabled={busy} onClick={() => onBuy(plan, 1)}>{label}</button>}
    </li>;
  }

  // Admin có thể vừa hạ mức tối đa trong lúc trang đang mở.
  const quantity = Math.min(picked, max);
  const { unit, what } = SOLD[kind];
  const size = SOLD[kind].size(plan);
  const validDays = plan.aiCreditsValidDays ?? plan.submitCreditsValidDays;
  const { total, full, percent } = quote(plan, quantity);

  return <li className="pp-addon ppa-card">
    {thumb}
    <div>
      <h5>Thêm {what}</h5>
      <span className="ppa-unit">{money(plan.priceVnd)} mỗi {size === 1 ? unit : `${size} ${unit}`}</span>
      <small>{validDays ? `Dùng trong ${validDays} ngày từ lúc thanh toán` : 'Dùng đến hết gói tháng hiện tại'}</small>
      {kind === 'submits' && <><small>{SUBMITS_NOTE}</small><small>{SUBMITS_NO_PROMISE}</small></>}
    </div>
    <div className="ppa-picks" role="group" aria-label={`Số ${what} gợi ý`}>
      {suggestedQuantities(plan).map((n) => {
        const offer = quote(plan, n);
        return <button key={n} type="button" aria-pressed={n === quantity} disabled={busy} onClick={() => setPicked(n)}>
          <b>{n * size} {unit}</b><small>{offer.percent > 0 ? `Giảm ${offer.percent}%` : money(offer.total)}</small>
        </button>;
      })}
    </div>
    <div className="ppa-custom">
      <span>Hoặc tự chọn</span>
      <div className="ppa-step">
        <button type="button" aria-label={`Bớt ${what}`} disabled={busy || quantity <= 1} onClick={() => setPicked(quantity - 1)}><Minus aria-hidden /></button>
        <b>{quantity * size} {unit}</b>
        <button type="button" aria-label={`Thêm ${what}`} disabled={busy || quantity >= max} onClick={() => setPicked(quantity + 1)}><Plus aria-hidden /></button>
      </div>
    </div>
    <p className="ppa-total" aria-live="polite">
      <span>Tổng {quantity * size} {unit}</span>
      <b className="display">{money(total)}</b>
      {percent > 0 && <><s><span className="sr-only">Giá gốc </span>{money(full)}</s><span className="ppa-save">Tiết kiệm {money(full - total)}</span></>}
    </p>
    <button type="button" className="btn btn-gold" disabled={busy} onClick={() => onBuy(plan, quantity)}>Mua {quantity * size} {what} · {money(total)}</button>
  </li>;
}
