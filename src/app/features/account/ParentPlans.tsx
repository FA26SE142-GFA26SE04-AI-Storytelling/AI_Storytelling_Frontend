import { ArrowDown, Check, Minus } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatVnDate } from '@/app/features/events/eventTime';
import { prefersReducedMotion } from '@/app/lib/motion';
import PlanArt from './PlanArt';
import type { MyQuotaDto, SubscriptionPlanDto } from '@/app/types/backendContracts';

const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');
const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`;
const ADD_ONS_ID = 'goi-bo-sung';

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
function lookOf({ benefits, aiCredits }: SubscriptionPlanDto): { kind: 'create' | 'family' | 'read'; suits: string } {
  if (aiCredits > 0) return { kind: 'create', suits: 'Truyện riêng cho con' };
  if ((benefits?.maxChildProfiles ?? 0) > 4) return { kind: 'family', suits: 'Nhà đông bé, đọc nhiều' };
  return { kind: 'read', suits: 'Nhà đọc đều mỗi ngày' };
}

/** Loại gói bổ sung, quyết định hình và thứ tự; gói chỉ thêm hồ sơ hoặc trợ lý viết là 'other'. */
function addOnKind(plan: SubscriptionPlanDto): 'ai' | 'reads' | 'other' {
  if (plan.aiCredits > 0) return 'ai';
  return (plan.addOnBenefits?.libraryStories ?? 0) > 0 ? 'reads' : 'other';
}

/** Phần gói bổ sung cộng thêm, viết gọn cho thẻ; hộp xác nhận vẫn dùng câu đầy đủ trong addOnText. */
function addOnTitle(plan: SubscriptionPlanDto): string {
  const a = plan.addOnBenefits;
  const parts = [
    plan.aiCredits > 0 && `${plan.aiCredits} truyện AI`,
    a && a.libraryStories > 0 && `${a.libraryStories} lượt đọc`,
    a && a.childProfiles > 0 && `${a.childProfiles} hồ sơ bé`,
    a && a.writingAssistPerDay > 0 && `${a.writingAssistPerDay} lượt trợ lý viết mỗi ngày`,
  ].filter(Boolean);
  return parts.length > 0 ? `Thêm ${parts.join(', ')}` : plan.name;
}

const NEEDS_PLAN = 'Đăng ký gói tháng trước để mua thêm.';

/** Lý do chưa mua được gói bổ sung, hiện thay cho nút; null = mua được. */
function blockedReason(plan: SubscriptionPlanDto, quota: MyQuotaDto | null): string | null {
  if (quota && !quota.plan) return NEEDS_PLAN;
  const a = plan.addOnBenefits;
  const onlyReads = addOnKind(plan) === 'reads' && !a?.childProfiles && !a?.writingAssistPerDay;
  // Chu kỳ không giới hạn thì Backend không cộng thêm lượt đọc: mua là mất tiền.
  if (onlyReads && quota?.benefits?.weeklyNewLibraryStories === null) return 'Bạn đang đọc không giới hạn, chưa cần mua';
  return plan.isPurchasable ? null : plan.lockedReason || 'Chưa mua được lúc này';
}

/** Trạng thái và dòng phụ của cột "Đọc truyện"; null khi Backend không trả đủ số. */
function readsStatus({ benefits, newLibraryStoriesUsed: used }: MyQuotaDto): { status: string; note?: string; out?: boolean } | null {
  const limit = benefits?.weeklyNewLibraryStories;
  if (!benefits || typeof used !== 'number' || limit === undefined) return null;
  if (limit === null) return { status: 'Không giới hạn' };
  const countsReads = benefits.libraryLimitRule === 'Reads' || benefits.libraryLimitRule === 'Opens';
  const left = limit - used;
  return {
    out: left <= 0,
    status: left > 0 ? `Còn ${left} ${countsReads ? 'lượt' : 'truyện mới'}` : 'Hết lượt',
    note: `${countsReads ? `Đã đọc ${used}/${limit} lần` : `Truyện mới: ${used}/${limit}`} · làm mới ngày ${formatVnDate(benefits.newLibraryStoriesResetsAt)}`,
  };
}

/** Đưa tới phần Gói bổ sung; chỉ cuộn trang, không mua gì. */
function goToAddOns() {
  const target = document.getElementById(ADD_ONS_ID);
  target?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  target?.focus({ preventScroll: true });
}

/** Một cột lượt trên dải gói đang dùng; `canBuy` = đã hết lượt và có gói bổ sung mua được ngay. */
function Credit({ title, status, note, canBuy }: { title: string; status?: string; note?: string; canBuy: boolean }) {
  return <div className="pp-credit">
    <div>
      <span>{title}</span>
      {status && <b>{status}</b>}
      {note && <small>{note}</small>}
    </div>
    {canBuy && <button type="button" className="btn btn-gold" aria-label={`Xem gói bổ sung cho ${title}`} onClick={goToAddOns}>Mua thêm<ArrowDown className="ic" aria-hidden /></button>}
  </div>;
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
  onBuy: (plan: SubscriptionPlanDto) => void;
};

/** Khung chọn gói của phụ huynh: gói đang dùng, gói tháng, gói bổ sung. Không giữ state. */
export default function ParentPlans({ quota, showQuota, plans, hint, busy, isCurrent, labelOf, onBuy }: Props) {
  const monthly = plans?.filter((plan) => plan.planType !== 'AddOn') ?? [];
  const order = { ai: 0, reads: 1, other: 2 };
  const addOns = (plans?.filter((plan) => plan.planType === 'AddOn') ?? []).sort((a, b) => order[addOnKind(a)] - order[addOnKind(b)]);
  const buyable = addOns.filter((plan) => !blockedReason(plan, quota));
  const lasting = quota?.plan ? quota.trialCredits + quota.otherCredits : 0;
  const waiting = quota ? undefined : '…';
  const reads = quota ? readsStatus(quota) : null;
  const unlimitedNow = quota?.benefits?.weeklyNewLibraryStories === null;

  return <div className="pp-panel">
    {showQuota && <section className="pp-now" aria-label="Gói đang dùng">
      <div className="pp-now-plan">
        <span>Gói đang dùng</span>
        <b>{quota ? quota.plan?.planName ?? 'Miễn phí' : '…'}</b>
        {quota?.plan && <span>Đến {day(quota.plan.endAt)}</span>}
        {quota?.nextPlan && <span>Tiếp theo: {quota.nextPlan.planName} từ {day(quota.nextPlan.startAt)}</span>}
      </div>
      <div className="pp-credits">
        <Credit title="Truyện AI" status={quota ? (quota.totalRemaining > 0 ? `Còn ${quota.totalRemaining} lượt` : 'Hết lượt') : waiting}
          note={lasting > 0 ? `Trong đó ${lasting} lượt không hết hạn` : undefined}
          canBuy={!!quota && quota.totalRemaining <= 0 && buyable.some((plan) => plan.aiCredits > 0)} />
        <Credit title="Đọc truyện" status={reads?.status ?? waiting} note={reads?.note}
          canBuy={!!reads?.out && buyable.some((plan) => (plan.addOnBenefits?.libraryStories ?? 0) > 0)} />
      </div>
      {hint && <p>{hint}</p>}
    </section>}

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
      <p className="pp-sub">{quota && !quota.plan ? NEEDS_PLAN : 'Mua lẻ khi thiếu lượt. Dùng đến hết gói tháng hiện tại.'}</p>
      <ul className="pp-addons">
        {addOns.map((plan) => {
          const reason = blockedReason(plan, quota);
          const title = addOnTitle(plan);
          return <li key={plan.id} className="pp-addon">
            <div className="pp-thumb"><PlanArt kind={`add-${addOnKind(plan)}`} /></div>
            <div>
              <h5>{title}</h5>
              <b className="pp-addon-price">{money(plan.priceVnd)}</b>
              {/* Chưa có gói thì lý do đã ghi một lần dưới tiêu đề. */}
              {reason && reason !== NEEDS_PLAN && <span className="pp-reason">{reason}</span>}
            </div>
            {!reason && <button type="button" className="btn btn-gold" aria-label={`${labelOf(plan)}: ${title}, ${money(plan.priceVnd)}`} disabled={busy} onClick={() => onBuy(plan)}>{labelOf(plan)}</button>}
          </li>;
        })}
      </ul>
    </section>}

    {(plans?.length ?? 0) > 0 && <p className="pp-foot">Chia sẻ truyện lên cộng đồng: tạo tranh và giọng đọc cho bản chia sẻ dùng 1 lượt AI.</p>}
  </div>;
}
