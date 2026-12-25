import { BookOpen, Minus, Users, WandSparkles, type LucideIcon } from 'lucide-react';
import { formatVnDate } from '@/app/features/events/eventTime';
import { addOnParts } from './addOnText';
import type { MyQuotaDto, SubscriptionPlanDto } from '@/app/types/backendContracts';

const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');
const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

/** Hạn mức nói theo cách phụ huynh hình dung; làm tròn xuống để không hứa nhiều hơn gói có. */
function readsLine(limit: number | null | undefined): string {
  if (limit == null) return 'Đọc không giới hạn';
  return limit >= 30 ? `Khoảng ${Math.floor(limit / 30)} truyện mỗi ngày` : `${limit} lần đọc mỗi tháng`;
}

function cardLines({ benefits, aiCredits }: SubscriptionPlanDto): { Icon: LucideIcon; text: string; none?: boolean }[] {
  return [
    { Icon: BookOpen, text: readsLine(benefits?.weeklyNewLibraryStories) },
    { Icon: Users, text: `Tối đa ${benefits?.maxChildProfiles ?? 4} bé` },
    aiCredits > 0
      ? { Icon: WandSparkles, text: `${aiCredits} truyện AI mỗi tháng` }
      : { Icon: Minus, text: 'Không có truyện AI', none: true },
  ];
}

const extras = (plan: SubscriptionPlanDto) => {
  const a = plan.addOnBenefits;
  return {
    reads: (a?.libraryStories ?? 0) > 0,
    ai: plan.aiCredits > 0,
    other: (a?.childProfiles ?? 0) > 0 || (a?.writingAssistPerDay ?? 0) > 0,
  };
};

/** Chu kỳ đang đọc không giới hạn thì lượt đọc mua thêm không cộng được gì: không bán gói chỉ có lượt đọc. */
function isUseful(plan: SubscriptionPlanDto, quota: MyQuotaDto | null): boolean {
  const { reads, ai, other } = extras(plan);
  return !(reads && !ai && !other && quota?.benefits?.weeklyNewLibraryStories === null);
}

function addOnTitle(plan: SubscriptionPlanDto): string {
  const { reads, ai, other } = extras(plan);
  if (ai && !reads && !other) return 'Cần thêm truyện AI?';
  if (reads && !ai && !other) return 'Cần thêm lượt đọc?';
  return plan.name;
}

function libraryLine({ benefits, newLibraryStoriesUsed: used }: MyQuotaDto): string {
  if (!benefits || typeof used !== 'number' || benefits.weeklyNewLibraryStories === undefined) return '';
  const limit = benefits.weeklyNewLibraryStories;
  if (limit === null) return 'Đọc không giới hạn';
  const countsReads = benefits.libraryLimitRule === 'Reads' || benefits.libraryLimitRule === 'Opens';
  return `${countsReads ? `Đã đọc ${used}/${limit} lần` : `Truyện mới: ${used}/${limit}`} · làm mới ngày ${formatVnDate(benefits.newLibraryStoriesResetsAt)}`;
}

function CurrentPlan({ quota, hint }: { quota: MyQuotaDto | null; hint: string }) {
  const lasting = quota?.plan ? quota.trialCredits + quota.otherCredits : 0;
  const library = quota ? libraryLine(quota) : '';
  return <div className="pp-current" role="group" aria-label="Gói của bạn">
    <div>
      <b className="display pp-current-name">{quota === null ? '…' : quota.plan?.planName ?? 'Miễn phí'}</b>
      {quota?.plan && <span>Dùng đến {day(quota.plan.endAt)}</span>}
      {quota?.nextPlan && <span>Tiếp theo: {quota.nextPlan.planName} từ {day(quota.nextPlan.startAt)}</span>}
    </div>
    {quota && <div className="pp-current-left">
      <span>{quota.totalRemaining > 0 ? `Còn ${quota.totalRemaining} lượt tạo truyện AI` : 'Đã hết lượt tạo truyện AI'}</span>
      {lasting > 0 && <span>{lasting} lượt không hết hạn</span>}
      {library && <span>{library}</span>}
    </div>}
    {hint && <p className="pp-hint">{hint}</p>}
  </div>;
}

/** Khung chọn gói của phụ huynh: gói đang dùng, các gói tháng, phần mua thêm. Không giữ state. */
export default function ParentPlans({ quota, showQuota, plans, hint, busy, isCurrent, labelOf, onBuy }: {
  quota: MyQuotaDto | null;
  /** false = không được xem lượt, nên không biết đang dùng gói nào. */
  showQuota: boolean;
  /** null = đang tải. */
  plans: SubscriptionPlanDto[] | null;
  hint: string;
  busy: boolean;
  isCurrent: (plan: SubscriptionPlanDto) => boolean;
  labelOf: (plan: SubscriptionPlanDto) => string;
  onBuy: (plan: SubscriptionPlanDto) => void;
}) {
  const monthly = plans?.filter((plan) => plan.planType !== 'AddOn') ?? [];
  // Chưa có gói thì chưa mua thêm được: ẩn hẳn thay vì hiện nút khóa.
  const addOns = quota && !quota.plan ? [] : plans?.filter((plan) => plan.planType === 'AddOn' && isUseful(plan, quota)) ?? [];

  return <div className="pp-panel">
    {showQuota && <CurrentPlan quota={quota} hint={hint} />}
    {plans === null && <p className="sub">Đang tải…</p>}

    {monthly.length > 0 && <div className="pp-grid">
      {monthly.map((plan) => {
        const current = isCurrent(plan);
        return <article key={plan.id} className={`pp-card${current ? ' current' : ''}`}>
          {current && <span className="pp-tag">Đang dùng</span>}
          <h4 className="display">{plan.name}</h4>
          <b className="pp-price">{money(plan.priceVnd)}</b>
          <ul>
            {cardLines(plan).map(({ Icon, text, none }) => <li key={text} className={none ? 'none' : undefined}><Icon className="ic" aria-hidden />{text}</li>)}
          </ul>
          <button type="button" className={`btn btn-c ${current || !quota?.plan ? 'btn-p' : 'btn-s'}`} disabled={busy || !plan.isPurchasable} onClick={() => onBuy(plan)}>{labelOf(plan)}</button>
          {!plan.isPurchasable && plan.lockedReason && <p className="pp-locked">{plan.lockedReason}</p>}
        </article>;
      })}
    </div>}

    {addOns.length > 0 && <ul className="pp-addons">
      {addOns.map((plan) => <li key={plan.id}>
        <div>
          <b>{addOnTitle(plan)}</b>
          <span>{addOnParts(plan).map((part, i) => (i ? `, ${part}` : part))} · <span className="pp-nowrap">{money(plan.priceVnd)}</span></span>
          {!plan.isPurchasable && plan.lockedReason && <span className="pp-locked">{plan.lockedReason}</span>}
        </div>
        <button type="button" className="btn btn-s" disabled={busy || !plan.isPurchasable} onClick={() => onBuy(plan)}>{labelOf(plan)}</button>
      </li>)}
    </ul>}

    {(plans?.length ?? 0) > 0 && <p className="pp-foot">
      Giá mỗi tháng. Không tự gia hạn, không tự trừ tiền.<br />Chia sẻ truyện lên cộng đồng: tạo tranh và giọng đọc cho bản chia sẻ dùng 1 lượt AI.
    </p>}
  </div>;
}
