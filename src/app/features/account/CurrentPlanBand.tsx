import { ArrowDown, BookOpen, WandSparkles, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatVnDate } from '@/app/features/events/eventTime';
import { prefersReducedMotion } from '@/app/lib/motion';
import type { MyQuotaDto, SubscriptionPlanDto } from '@/app/types/backendContracts';
import PlanArt, { type PlanArtKind } from './PlanArt';

/** Tiêu đề phần Gói bổ sung, nơi nút "Mua thêm" đưa tới. */
export const ADD_ONS_ID = 'goi-bo-sung';

const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`;
/** Hạn mức nhỏ (gói Miễn phí tính theo tuần) thì vẽ mỗi lượt một lá sen; lớn hơn thì dùng thanh tiến độ. */
const MAX_PADS = 10;

type Reads = { status: string; lines?: string[]; out?: boolean; used?: number; limit?: number };

/** Ô "Đọc truyện"; null khi Backend không trả đủ số. */
function readsStatus({ benefits, newLibraryStoriesUsed: used }: MyQuotaDto): Reads | null {
  const limit = benefits?.weeklyNewLibraryStories;
  if (!benefits || typeof used !== 'number' || limit === undefined) return null;
  if (limit === null) return { status: 'Không giới hạn' };
  const countsReads = benefits.libraryLimitRule === 'Reads' || benefits.libraryLimitRule === 'Opens';
  const left = limit - used;
  const week = benefits.newLibraryStoriesPeriod === 'Week' ? ' tuần này' : '';
  return {
    out: left <= 0,
    used,
    limit,
    status: `${left > 0 ? `Còn ${left} ${countsReads ? 'lượt' : 'truyện mới'}` : 'Hết lượt'}${week}`,
    lines: [countsReads ? `Đã đọc ${used}/${limit} lần` : `Truyện mới: ${used}/${limit}`, `Làm mới ngày ${formatVnDate(benefits.newLibraryStoriesResetsAt)}`],
  };
}

/** Lượt AI đến từ đâu và dùng đến khi nào, mỗi phần một dòng; chưa có gói và không mua thêm thì chỉ nói lượt từ đâu có. */
function aiLines({ plan, totalRemaining, cycleCredits, addOnCredits, addOnCreditsExpiresAt }: MyQuotaDto): string[] {
  if (totalRemaining <= 0) return [];
  if (!plan && addOnCredits <= 0) return ['Được tặng hoặc còn từ trước', 'Mỗi lượt tạo một truyện'];
  const until = addOnCreditsExpiresAt ? `, ${addOnCredits > 1 ? 'sớm nhất hết hạn' : 'dùng đến'} ${formatVnDate(addOnCreditsExpiresAt)}` : '';
  // Phần còn lại gồm cả lượt hoàn lại chỉ dùng được vài ngày, nên không ghi "không hết hạn".
  const rest = totalRemaining - cycleCredits - addOnCredits;
  return [
    ...(cycleCredits > 0 ? [`${cycleCredits} lượt của gói${plan ? `, dùng đến ${formatVnDate(plan.endAt)}` : ''}`] : []),
    ...(addOnCredits > 0 ? [`${addOnCredits} lượt mua thêm${until}`] : []),
    ...(rest > 0 ? [`${rest} lượt được tặng hoặc còn từ trước`] : []),
  ];
}

/** Đưa tới phần Gói bổ sung; chỉ cuộn trang, không mua gì. */
function goToAddOns() {
  const target = document.getElementById(ADD_ONS_ID);
  target?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  target?.focus({ preventScroll: true });
}

/** Một ô lượt trên dải, trang Creator cũng dùng; `canBuy` = đã hết lượt và có gói bổ sung mua được ngay. */
export function Credit({ icon: Icon, title, status, lines = [], canBuy, children }: { icon: LucideIcon; title: string; status?: string; lines?: string[]; canBuy: boolean; children?: ReactNode }) {
  return <div className="pp-credit">
    <span className="pp-credit-title"><Icon aria-hidden />{title}</span>
    {status && <b>{status}</b>}
    {children}
    {lines.length > 0 && <ul>{lines.map((line) => <li key={line}>{line}</li>)}</ul>}
    {canBuy && <button type="button" className="btn btn-gold" aria-label={`Xem gói bổ sung cho ${title}`} onClick={goToAddOns}>Mua thêm<ArrowDown className="ic" aria-hidden /></button>}
  </div>;
}

/** Lượt đọc đã dùng: lá sen đặc là còn, lá rỗng là đã dùng. Chỉ để nhìn nhanh, con số đã ghi bằng chữ. */
function ReadsMeter({ used, limit }: { used: number; limit: number }) {
  if (limit < 1 || limit > MAX_PADS) return <span className="pp-bar" aria-hidden="true"><i style={{ width: `${limit > 0 ? Math.min(100, (used / limit) * 100) : 100}%` }} /></span>;
  return <span className="pp-pads" aria-hidden="true">
    {Array.from({ length: limit }, (_, i) => <svg key={i} viewBox="0 0 28 20"><path className={i < limit - used ? undefined : 'used'} d="M14 10L25 4A13 8 0 1 0 27 11Z" /></svg>)}
  </span>;
}

/** Trăng, lau sậy và mặt nước phía sau dải, trang Creator cũng dùng. Chỉ để trang trí. */
export const Pond = () => <div className="pp-pond" aria-hidden="true">
  <svg className="pp-water" viewBox="0 0 640 100" preserveAspectRatio="none">
    <path className="far" d="M0 22Q120 0 260 18T640 4V100H0Z" />
    <path className="near" d="M0 56Q140 38 320 54T640 44V100H0Z" />
  </svg>
  <svg className="pp-reeds" viewBox="0 0 240 200">
    <circle cx="122" cy="84" r="80" />
    <path className="stem" d="M20 196Q14 130 26 72M38 198Q42 150 34 112" />
    <path className="cattail" d="M26 72V48M34 112V92" />
  </svg>
</div>;

/** Gói rẻ nhất đang mua được và cho đọc nhiều hơn mức Miễn phí; không biết mức Miễn phí thì không mời. */
function betterPlan(quota: MyQuotaDto | null, plans: SubscriptionPlanDto[]): SubscriptionPlanDto | undefined {
  const weekly = quota?.benefits?.weeklyNewLibraryStories;
  if (!quota || quota.plan || typeof weekly !== 'number') return undefined;
  const more = (limit: number | null | undefined) => limit === null || (typeof limit === 'number' && limit > (weekly * 31) / 7);
  return plans.filter((plan) => plan.isPurchasable && more(plan.benefits?.weeklyNewLibraryStories)).sort((a, b) => a.priceVnd - b.priceVnd)[0];
}

type Props = {
  /** null = đang tải. */
  quota: MyQuotaDto | null;
  /** Hình của gói đang dùng. */
  kind: PlanArtKind;
  /** Giải thích và gợi ý khi đã hết lượt đọc. */
  hint: string;
  canBuyAi: boolean;
  canBuyReads: boolean;
  /** Các gói tháng đang bán, để mời người dùng Miễn phí. */
  monthly: SubscriptionPlanDto[];
  busy: boolean;
  /** Mở hộp xác nhận của gói, chưa mua gì. */
  onView: (plan: SubscriptionPlanDto) => void;
};

/** Dải "Gói đang dùng": tên gói, hạn, lượt truyện AI và lượt đọc còn lại. */
export default function CurrentPlanBand({ quota, kind, hint, canBuyAi, canBuyReads, monthly, busy, onView }: Props) {
  const waiting = quota ? undefined : '…';
  const reads = quota ? readsStatus(quota) : null;
  const offer = betterPlan(quota, monthly);
  const offerReads = offer?.benefits?.weeklyNewLibraryStories;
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
    <Credit icon={WandSparkles} title="Truyện AI" status={quota ? (quota.totalRemaining > 0 ? `Còn ${quota.totalRemaining} lượt` : 'Hết lượt') : waiting}
      lines={quota ? aiLines(quota) : undefined} canBuy={!!quota && quota.totalRemaining <= 0 && canBuyAi} />
    <Credit icon={BookOpen} title="Đọc truyện" status={reads?.status ?? waiting} lines={reads ? reads.lines : quota ? ['Chưa xem được số lượt'] : undefined} canBuy={!!reads?.out && canBuyReads}>
      {reads?.used !== undefined && reads.limit !== undefined && <ReadsMeter used={reads.used} limit={reads.limit} />}
    </Credit>
    {hint && <p>{hint}</p>}
    {offer && <div className="pp-invite">
      <span><b>Bé muốn đọc nhiều hơn?</b> {offer.name} {offerReads === null ? 'cho đọc không giới hạn' : `có ${offerReads} lần đọc mỗi tháng`}, <span className="price">{money(offer.priceVnd)}/tháng</span>.</span>
      <button type="button" className="btn btn-gold" disabled={busy} onClick={() => onView(offer)}>Xem {offer.name}</button>
    </div>}
  </section>;
}
