import { Check, Minus, Send, WandSparkles } from 'lucide-react';
import { formatVnDate } from '@/app/features/events/eventTime';
import type { CreatorCreditBalanceDto, CreatorQuotaDto, SubscriptionPlanDto } from '@/app/types/backendContracts';
import AddOnCard from './AddOnCard';
import { ADD_ONS_ID, Credit, Pond } from './CurrentPlanBand';
import PlanArt, { type PlanArtKind } from './PlanArt';
import { creatorAddOnKind, creatorFeatures, creatorLook, creditLines, isCurrentCreatorPlan } from './creatorPlanText';

const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

/** Phần còn lại của hạn mức miễn phí tháng. Chỉ để nhìn nhanh, con số đã ghi bằng chữ. */
const Meter = ({ monthlyAllowance: limit, monthlyRemaining: left }: CreatorCreditBalanceDto) => (limit > 0
  ? <span className="pp-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, Math.max(0, (left / limit) * 100))}%` }} /></span>
  : null);

/** Dải "Gói đang dùng" của Creator: tên gói, hạn, lượt truyện AI và lượt gửi duyệt còn lại. */
function CreatorBand({ quota, kind, canBuyAi, canBuySubmits }: { quota: CreatorQuotaDto | null; kind: PlanArtKind; canBuyAi: boolean; canBuySubmits: boolean }) {
  const credits = [
    { icon: WandSparkles, title: 'Truyện AI', balance: quota?.aiCredits, onSale: canBuyAi },
    { icon: Send, title: 'Gửi duyệt', balance: quota?.submitCredits, onSale: canBuySubmits },
  ];
  return <section className="pp-now" aria-label="Gói đang dùng">
    <Pond />
    <div className="pp-now-plan">
      <div className="pp-now-art"><PlanArt kind={kind} /></div>
      <div>
        <span>Gói đang dùng</span>
        <b>{quota ? quota.plan?.planName ?? 'Miễn phí' : '…'}</b>
        {quota?.plan && <span>Dùng đến {formatVnDate(quota.plan.endAt)}</span>}
        {quota?.nextPlan && <span>Tiếp theo: {quota.nextPlan.planName} từ {formatVnDate(quota.nextPlan.startAt)}</span>}
      </div>
    </div>
    {credits.map(({ icon, title, balance, onSale }) => <Credit key={title} icon={icon} title={title}
      status={!balance ? '…' : balance.totalRemaining > 0 ? `Còn ${balance.totalRemaining} lượt` : 'Hết lượt'}
      lines={balance && creditLines(balance)} canBuy={!!balance && balance.totalRemaining <= 0 && onSale}>
      {balance && <Meter {...balance} />}
    </Credit>)}
    {quota && <p>Lượt miễn phí làm mới ngày {formatVnDate(quota.monthlyAllowanceResetsAt)}</p>}
  </section>;
}

type Props = {
  /** null = đang tải hoặc tải lỗi. */
  quota: CreatorQuotaDto | null;
  /** false: không có quyền xem lượt, chỉ hiện các gói đang bán. */
  showQuota: boolean;
  error: boolean;
  /** Gói đang bán cho Creator; null = đang tải. */
  plans: SubscriptionPlanDto[] | null;
  busy: boolean;
  labelOf: (plan: SubscriptionPlanDto) => string;
  /** Mở hộp xác nhận, chưa mua gì. */
  onBuy: (plan: SubscriptionPlanDto, quantity?: number) => void;
};

/** Khung chọn gói của Creator, cùng hình thức với trang phụ huynh. Không giữ state. */
export default function CreatorPlans({ quota, showQuota, error, plans, busy, labelOf, onBuy }: Props) {
  const main = plans?.filter((plan) => plan.planType !== 'AddOn') ?? [];
  const monthly = main.some((plan) => plan.planType === 'CreatorMonthly');
  const order = { ai: 0, submits: 1, reads: 2, other: 3 };
  const addOns = (plans?.filter((plan) => plan.planType === 'AddOn') ?? []).sort((a, b) => order[creatorAddOnKind(a)] - order[creatorAddOnKind(b)]);
  const buyable = addOns.filter((plan) => plan.isPurchasable);
  const hasDiscount = buyable.some((plan) => (plan.maxQuantity ?? 1) > 1 && (plan.quantityDiscounts?.length ?? 0) > 0);
  const isCurrent = (plan: SubscriptionPlanDto) => isCurrentCreatorPlan(plan, quota?.plan);
  const currentPlan = main.find(isCurrent);

  return <div className="pp-panel">
    {showQuota && (error ? <p className="notice warn" data-inline-notice>Chưa tải được lượt của bạn. Hãy tải lại trang.</p>
      : <CreatorBand quota={quota} kind={currentPlan ? creatorLook(currentPlan).kind : 'create'}
        canBuyAi={buyable.some((plan) => plan.aiCredits > 0)} canBuySubmits={buyable.some((plan) => (plan.submitCredits ?? 0) > 0)} />)}

    {plans === null && <p className="sub">Đang tải…</p>}
    {plans?.length === 0 && <p className="notice warn" data-inline-notice>Hiện chưa có gói nào đang bán.</p>}

    {main.length > 0 && <section>
      <h4>{monthly ? 'Gói tháng' : 'Gói đang bán'}</h4>
      {monthly && <p className="pp-sub">Chọn gói hợp với cách bạn sáng tác. Không tự gia hạn, không tự trừ tiền.</p>}
      <div className="pp-grid">
        {main.map((plan) => {
          const current = isCurrent(plan);
          const { kind, suits } = creatorLook(plan);
          return <article key={plan.id} className={`pp-card ${kind}${current ? ' current' : ''}`}>
            <div className="pp-scene"><PlanArt kind={kind} /></div>
            {current && <span className="pp-tag">Đang dùng</span>}
            <h5>{plan.name}</h5>
            <p className="pp-suits">{suits}</p>
            <p className="pp-price"><b>{money(plan.priceVnd)}</b> / {plan.planType === 'CreatorPack' ? 'lần mua' : 'tháng'}</p>
            <ul>
              {creatorFeatures(plan).map(({ key, count, text, none }) => <li key={key} className={none ? 'none' : undefined}>
                {none ? <Minus aria-hidden /> : <Check aria-hidden />}<span>{count && <><b>{count}</b> </>}{text}</span>
              </li>)}
            </ul>
            <button type="button" className={`btn btn-c ${current || !quota?.plan ? 'btn-p' : 'btn-s'}`} disabled={busy || !plan.isPurchasable} onClick={() => onBuy(plan)}>{labelOf(plan)}</button>
            {!plan.isPurchasable && plan.lockedReason && <p className="pp-reason">{plan.lockedReason}</p>}
          </article>;
        })}
      </div>
    </section>}

    {addOns.length > 0 && <section>
      <h4 id={ADD_ONS_ID} tabIndex={-1}>Gói bổ sung</h4>
      <p className="pp-sub">Mua lẻ khi thiếu lượt. {hasDiscount ? 'Mua nhiều được giảm giá.' : 'Dùng đến hết gói tháng hiện tại.'}</p>
      <ul className="pp-addons">
        {addOns.map((plan) => <AddOnCard key={plan.id} plan={plan} kind={creatorAddOnKind(plan)} busy={busy} label={labelOf(plan)} onBuy={onBuy}
          reason={plan.isPurchasable ? null : plan.lockedReason || 'Chưa mua được lúc này'} />)}
      </ul>
    </section>}
  </div>;
}
