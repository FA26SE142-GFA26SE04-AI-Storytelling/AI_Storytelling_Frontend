import { Check, Minus } from 'lucide-react';
import type { ReactNode } from 'react';
import AddOnCard from './AddOnCard';
import CurrentPlanBand, { ADD_ONS_ID } from './CurrentPlanBand';
import PlanArt from './PlanArt';
import { addOnKind } from './addOnText';
import type { MyQuotaDto, SubscriptionPlanDto } from '@/app/types/backendContracts';

const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

type Feature = { key: string; text: ReactNode; none?: boolean };

/** Tính năng trên thẻ gói tháng; chỉ ghi phần Backend xác nhận gói có. */
function features({ benefits, aiCredits }: SubscriptionPlanDto): Feature[] {
  const limit = benefits?.weeklyNewLibraryStories;
  return [
    { key: 'reads', text: limit == null ? 'Đọc không giới hạn' : <><b>{limit} lần đọc</b> mỗi tháng</> },
    { key: 'children', text: <>Tối đa <b>{benefits?.maxChildProfiles ?? 4} bé</b></> },
    aiCredits > 0
      ? { key: 'ai', text: <><b>{aiCredits} truyện AI</b> mỗi tháng</> }
      : { key: 'ai', text: 'Không kèm truyện AI', none: true },
    ...(benefits && benefits.writingAssistPerDay > 0 ? [{ key: 'writing', text: `${benefits.writingAssistPerDay} lượt trợ lý viết mỗi ngày` }] : []),
    ...(benefits?.canCopyRoadmapTemplates ? [{ key: 'roadmap', text: 'Lộ trình đọc mẫu cho bé' }] : []),
  ];
}

/** Hình và câu ngắn suy từ quyền lợi chứ không theo tên gói, để Admin thêm hay đổi tên gói vẫn đúng. */
export function lookOf({ benefits, aiCredits }: SubscriptionPlanDto): { kind: 'create' | 'family' | 'read'; suits: string } {
  if (aiCredits > 0) return { kind: 'create', suits: 'Truyện riêng cho con' };
  if ((benefits?.maxChildProfiles ?? 0) > 4) return { kind: 'family', suits: 'Nhà đông bé, đọc nhiều' };
  return { kind: 'read', suits: 'Nhà đọc đều mỗi ngày' };
}

/** Lý do chưa mua được gói bổ sung, hiện thay cho nút; null = mua được. */
function blockedReason(plan: SubscriptionPlanDto, quota: MyQuotaDto | null): string | null {
  const a = plan.addOnBenefits;
  const onlyReads = addOnKind(plan) === 'reads' && !a?.childProfiles && !a?.writingAssistPerDay && !plan.submitCredits;
  // Chu kỳ không giới hạn thì Backend không cộng thêm lượt đọc: mua là mất tiền.
  if (onlyReads && quota?.benefits?.weeklyNewLibraryStories === null) return 'Bạn đang đọc không giới hạn, chưa cần mua';
  return plan.isPurchasable ? null : plan.lockedReason || 'Chưa mua được lúc này';
}

type Props = {
  quota: MyQuotaDto | null;
  /** false = không được xem lượt, nên không biết đang dùng gói nào. */
  showQuota: boolean;
  /** null = đang tải. */
  plans: SubscriptionPlanDto[] | null;
  /** Giải thích và gợi ý khi đã hết lượt đọc. */
  hint: string;
  busy: boolean;
  isCurrent: (plan: SubscriptionPlanDto) => boolean;
  labelOf: (plan: SubscriptionPlanDto) => string;
  /** Số lượng chỉ có với gói bổ sung cho mua nhiều; bỏ trống là 1. */
  onBuy: (plan: SubscriptionPlanDto, quantity?: number) => void;
};

/** Khung chọn gói của phụ huynh: gói đang dùng, gói tháng, gói bổ sung. Không giữ state. */
export default function ParentPlans({ quota, showQuota, plans, hint, busy, isCurrent, labelOf, onBuy }: Props) {
  const monthly = plans?.filter((plan) => plan.planType !== 'AddOn') ?? [];
  const order = { ai: 0, reads: 1, submits: 2, other: 3 };
  // Gói bổ sung chỉ mua được khi đang có gói tháng, nên chưa có gói thì ẩn cả phần.
  const addOns = (quota?.plan ? plans?.filter((plan) => plan.planType === 'AddOn') ?? [] : []).sort((a, b) => order[addOnKind(a)] - order[addOnKind(b)]);
  const buyable = addOns.filter((plan) => !blockedReason(plan, quota));
  const aiHasOwnExpiry = addOns.some((plan) => plan.aiCreditsValidDays);
  const submitHasOwnExpiry = addOns.some((plan) => plan.submitCreditsValidDays);
  const hasDiscount = buyable.some((plan) => (plan.maxQuantity ?? 1) > 1 && (plan.quantityDiscounts?.length ?? 0) > 0);
  const currentPlan = monthly.find(isCurrent);
  const currentKind = currentPlan ? lookOf(currentPlan).kind : quota?.plan?.planType === 'Creative' ? 'create' : 'read';
  const unlimitedNow = quota?.benefits?.weeklyNewLibraryStories === null;

  return <div className="pp-panel">
    {showQuota && <CurrentPlanBand quota={quota} kind={currentKind} hint={hint} monthly={monthly} busy={busy} onView={onBuy}
      canBuyAi={buyable.some((plan) => plan.aiCredits > 0)} canBuyReads={buyable.some((plan) => (plan.addOnBenefits?.libraryStories ?? 0) > 0)} />}

    {plans === null && <p className="sub">Đang tải…</p>}

    {monthly.length > 0 && <section>
      <h4>Gói tháng</h4>
      <p className="pp-sub">Chọn gói hợp với nhà mình. Không tự gia hạn, không tự trừ tiền.</p>
      <div className="pp-grid">
        {monthly.map((plan) => {
          const current = isCurrent(plan);
          const { kind, suits } = lookOf(plan);
          return <article key={plan.id} className={`pp-card ${kind}${current ? ' current' : ''}`}>
            <div className="pp-scene"><PlanArt kind={kind} /></div>
            {current && <span className="pp-tag">Đang dùng</span>}
            <h5>{plan.name}</h5>
            <p className="pp-suits">{suits}</p>
            <p className="pp-price"><b>{money(plan.priceVnd)}</b> / tháng</p>
            {current && unlimitedNow && typeof plan.benefits?.weeklyNewLibraryStories === 'number' && <p className="pp-renewal">Quyền lợi khi gia hạn:</p>}
            <ul>
              {features(plan).map(({ key, text, none }) => <li key={key} className={none ? 'none' : undefined}>
                {none ? <Minus aria-hidden /> : <Check aria-hidden />}<span>{text}</span>
              </li>)}
            </ul>
            <button type="button" className={`btn btn-c ${current || !quota?.plan ? 'btn-p' : 'btn-s'}`} disabled={busy || !plan.isPurchasable} onClick={() => onBuy(plan)}>{labelOf(plan)}</button>
            {!plan.isPurchasable && plan.lockedReason && <p className="pp-reason">{plan.lockedReason}</p>}
          </article>;
        })}
      </div>
      {monthly.some((plan) => typeof plan.benefits?.weeklyNewLibraryStories === 'number') && <p className="pp-foot">Số lần đọc dùng chung cho cả nhà.</p>}
    </section>}

    {addOns.length > 0 && <section>
      <h4 id={ADD_ONS_ID} tabIndex={-1}>Gói bổ sung</h4>
      <p className="pp-sub">{hasDiscount ? 'Chọn đúng số lượt nhà mình cần. Mua nhiều được giảm giá.' : submitHasOwnExpiry
        ? 'Mua lẻ khi thiếu lượt. Hạn dùng ghi trên từng gói.' : aiHasOwnExpiry
        ? 'Mua lẻ khi thiếu lượt. Lượt đọc dùng đến hết gói tháng hiện tại; lượt truyện AI có hạn riêng.'
        : 'Mua lẻ khi thiếu lượt. Dùng đến hết gói tháng hiện tại.'}</p>
      <ul className="pp-addons">
        {addOns.map((plan) => <AddOnCard key={plan.id} plan={plan} reason={blockedReason(plan, quota)} busy={busy} label={labelOf(plan)} onBuy={onBuy} />)}
      </ul>
    </section>}

    {(plans?.length ?? 0) > 0 && <p className="pp-foot">Chia sẻ truyện lên cộng đồng: tạo tranh và giọng đọc cho bản chia sẻ dùng 1 lượt AI.</p>}
  </div>;
}
