import { BookOpen, Map, Minus, PencilLine, Users, WandSparkles, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatVnDate } from '@/app/features/events/eventTime';
import { addOnParts } from './addOnText';
import type { MyQuotaDto, SubscriptionPlanDto } from '@/app/types/backendContracts';

const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');
const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

type Feature = { Icon: LucideIcon; text: string; note?: string; none?: boolean };

/** Tính năng trên thẻ gói tháng; chỉ ghi phần Backend xác nhận gói có. */
function features({ benefits, aiCredits }: SubscriptionPlanDto): Feature[] {
  const limit = benefits?.weeklyNewLibraryStories;
  return [
    limit == null
      ? { Icon: BookOpen, text: 'Đọc không giới hạn' }
      // Làm tròn xuống để không hứa nhiều hơn gói có.
      : { Icon: BookOpen, text: `${limit} lần đọc mỗi tháng cho cả nhà`, note: limit >= 30 ? `Khoảng ${Math.floor(limit / 30)} truyện mỗi ngày` : undefined },
    { Icon: Users, text: `Tối đa ${benefits?.maxChildProfiles ?? 4} bé` },
    aiCredits > 0
      ? { Icon: WandSparkles, text: `${aiCredits} truyện AI mỗi tháng` }
      : { Icon: Minus, text: 'Không kèm truyện AI', none: true },
    ...(benefits && benefits.writingAssistPerDay > 0 ? [{ Icon: PencilLine, text: `${benefits.writingAssistPerDay} lượt trợ lý viết mỗi ngày` }] : []),
    ...(benefits?.canCopyRoadmapTemplates ? [{ Icon: Map, text: 'Lộ trình đọc mẫu cho bé' }] : []),
  ];
}

/** Suy từ quyền lợi chứ không theo tên gói, để Admin thêm hay đổi tên gói vẫn đúng. */
function suitedFor({ benefits, aiCredits }: SubscriptionPlanDto): string {
  if (aiCredits > 0) return 'Hợp với nhà muốn có truyện riêng cho con';
  if ((benefits?.maxChildProfiles ?? 0) > 4) return 'Hợp với nhà đông bé, đọc nhiều';
  return 'Hợp với nhà đọc đều, dùng truyện có sẵn';
}

/** Gói bổ sung thuộc ô lượt nào; gói chỉ thêm hồ sơ hoặc trợ lý viết không thuộc ô nào. */
function addOnKind(plan: SubscriptionPlanDto): 'ai' | 'reads' | 'other' {
  if (plan.aiCredits > 0) return 'ai';
  return (plan.addOnBenefits?.libraryStories ?? 0) > 0 ? 'reads' : 'other';
}

/** Lý do chưa mua được gói bổ sung, hiện thay cho nút; null = mua được. */
function blockedReason(plan: SubscriptionPlanDto, quota: MyQuotaDto | null): string | null {
  if (quota && !quota.plan) return 'Đăng ký gói tháng trước để mua thêm';
  const a = plan.addOnBenefits;
  const onlyReads = addOnKind(plan) === 'reads' && !a?.childProfiles && !a?.writingAssistPerDay;
  // Chu kỳ không giới hạn thì Backend không cộng thêm lượt đọc: mua là mất tiền.
  if (onlyReads && quota?.benefits?.weeklyNewLibraryStories === null) return 'Bạn đang đọc không giới hạn, chưa cần mua';
  return plan.isPurchasable ? null : plan.lockedReason || 'Chưa mua được lúc này';
}

/** Trạng thái và dòng phụ của ô "Đọc truyện"; null khi Backend không trả đủ số. */
function readsStatus({ plan, benefits, newLibraryStoriesUsed: used }: MyQuotaDto): { status: string; note?: string } | null {
  const limit = benefits?.weeklyNewLibraryStories;
  if (!benefits || typeof used !== 'number' || limit === undefined) return null;
  if (limit === null) return { status: 'Không giới hạn', note: plan ? `Đến ${day(plan.endAt)}` : undefined };
  const countsReads = benefits.libraryLimitRule === 'Reads' || benefits.libraryLimitRule === 'Opens';
  const left = limit - used;
  return {
    status: left > 0 ? `Còn ${left} ${countsReads ? 'lượt' : 'truyện mới'}` : 'Hết lượt',
    note: `${countsReads ? `Đã đọc ${used}/${limit} lần` : `Truyện mới: ${used}/${limit}`} · làm mới ngày ${formatVnDate(benefits.newLibraryStoriesResetsAt)}`,
  };
}

type Buying = { quota: MyQuotaDto | null; busy: boolean; labelOf: (plan: SubscriptionPlanDto) => string; onBuy: (plan: SubscriptionPlanDto) => void };

function AddOns({ plans, named, quota, busy, labelOf, onBuy }: Buying & { plans: SubscriptionPlanDto[]; named?: boolean }) {
  if (plans.length === 0) return null;
  return <div className="pp-addons">
    <h5>Gói bổ sung</h5>
    <ul>
      {plans.map((plan) => {
        const reason = blockedReason(plan, quota);
        const adds = addOnParts(plan).join(', ');
        return <li key={plan.id} className={reason ? 'blocked' : undefined}>
          <div>
            {named && <b>{plan.name}</b>}
            <span>{adds}</span>
            <b className="pp-addon-price">{money(plan.priceVnd)}</b>
          </div>
          {reason
            ? <span className="pp-reason">{reason}</span>
            : <button type="button" className="btn btn-gold" aria-label={`${labelOf(plan)}: ${adds}, ${money(plan.priceVnd)}`} disabled={busy} onClick={() => onBuy(plan)}>{labelOf(plan)}</button>}
        </li>;
      })}
    </ul>
  </div>;
}

function CreditBox({ title, status, note, hint, children }: { title: string; status?: string; note?: string; hint?: string; children?: ReactNode }) {
  return <section className="pp-box">
    <h4>{title}</h4>
    {status && <b className="pp-status">{status}</b>}
    {note && <span className="pp-note">{note}</span>}
    {hint && <p className="pp-hint">{hint}</p>}
    {children}
  </section>;
}

/** Khung chọn gói của phụ huynh: gói đang dùng, số lượt kèm gói bổ sung, các gói tháng. Không giữ state. */
export default function ParentPlans({ quota, showQuota, plans, hint, busy, isCurrent, labelOf, onBuy }: Buying & {
  /** false = không được xem lượt, nên không biết đang dùng gói nào. */
  showQuota: boolean;
  /** null = đang tải. */
  plans: SubscriptionPlanDto[] | null;
  /** Giải thích và gợi ý khi đã hết lượt đọc. */
  hint: string;
  isCurrent: (plan: SubscriptionPlanDto) => boolean;
}) {
  const monthly = plans?.filter((plan) => plan.planType !== 'AddOn') ?? [];
  const addOns = plans?.filter((plan) => plan.planType === 'AddOn') ?? [];
  const ofKind = (kind: ReturnType<typeof addOnKind>) => addOns.filter((plan) => addOnKind(plan) === kind);
  const buying = { quota, busy, labelOf, onBuy };
  const noPlan = !!quota && !quota.plan;
  const lasting = quota?.plan ? quota.trialCredits + quota.otherCredits : 0;
  const waiting = showQuota && !quota ? '…' : undefined;
  const reads = quota ? readsStatus(quota) : null;
  const unlimitedNow = quota?.benefits?.weeklyNewLibraryStories === null;

  const credits = <div key="credits" className="pp-credits">
    <div className="pp-boxes">
      <CreditBox title="Truyện AI" status={quota ? (quota.totalRemaining > 0 ? `Còn ${quota.totalRemaining} lượt` : 'Hết lượt') : waiting}
        note={lasting > 0 ? `Trong đó ${lasting} lượt không hết hạn` : undefined}>
        <AddOns plans={ofKind('ai')} {...buying} />
      </CreditBox>
      <CreditBox title="Đọc truyện" status={reads?.status ?? waiting} note={reads?.note} hint={hint}>
        <AddOns plans={ofKind('reads')} {...buying} />
      </CreditBox>
    </div>
    <AddOns plans={ofKind('other')} named {...buying} />
    {addOns.length > 0 && !noPlan && <p className="pp-note">Lượt mua thêm hết hạn cùng gói tháng.</p>}
  </div>;

  const monthlyPlans = monthly.length > 0 && <div key="monthly" className="pp-monthly">
    <h4>Gói tháng</h4>
    <div className="pp-grid">
      {monthly.map((plan) => {
        const current = isCurrent(plan);
        return <article key={plan.id} className={`pp-card${current ? ' current' : ''}`}>
          {current && <span className="pp-tag">Đang dùng</span>}
          <h5>{plan.name}</h5>
          <p className="pp-price"><b>{money(plan.priceVnd)}</b> / tháng</p>
          <p className="pp-note">{suitedFor(plan)}</p>
          {current && unlimitedNow && typeof plan.benefits?.weeklyNewLibraryStories === 'number' && <p className="pp-renewal">Quyền lợi khi gia hạn:</p>}
          <ul>
            {features(plan).map(({ Icon, text, note, none }) => <li key={text} className={none ? 'none' : undefined}>
              <Icon className="ic" aria-hidden /><span>{text}{note && <span className="pp-note">{note}</span>}</span>
            </li>)}
          </ul>
          <button type="button" className={`btn btn-c ${current || !quota?.plan ? 'btn-p' : 'btn-s'}`} disabled={busy || !plan.isPurchasable} onClick={() => onBuy(plan)}>{labelOf(plan)}</button>
          {!plan.isPurchasable && plan.lockedReason && <p className="pp-reason">{plan.lockedReason}</p>}
        </article>;
      })}
    </div>
  </div>;

  return <div className="pp-panel">
    {showQuota && <div className="pp-current" role="group" aria-label="Gói của bạn">
      <b className="display pp-current-name">{quota === null ? '…' : quota.plan?.planName ?? 'Miễn phí'}</b>
      <div>
        {quota?.plan && <span>Dùng đến {day(quota.plan.endAt)}</span>}
        {quota?.nextPlan && <span>Tiếp theo: {quota.nextPlan.planName} từ {day(quota.nextPlan.startAt)}</span>}
      </div>
    </div>}
    {plans === null && <p className="sub">Đang tải…</p>}
    {noPlan ? [monthlyPlans, credits] : [credits, monthlyPlans]}
    {(plans?.length ?? 0) > 0 && <p className="pp-foot">
      Giá mỗi tháng. Không tự gia hạn, không tự trừ tiền.<br />Chia sẻ truyện lên cộng đồng: tạo tranh và giọng đọc cho bản chia sẻ dùng 1 lượt AI.
    </p>}
  </div>;
}
