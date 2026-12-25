import { ArrowDown, BookOpen, WandSparkles, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatVnDate } from '@/app/features/events/eventTime';
import { prefersReducedMotion } from '@/app/lib/motion';
import type { MyQuotaDto } from '@/app/types/backendContracts';
import PlanArt, { type PlanArtKind } from './PlanArt';

/** Tiêu đề phần Gói bổ sung, nơi nút "Mua thêm" đưa tới. */
export const ADD_ONS_ID = 'goi-bo-sung';

type Reads = { status: string; lines?: string[]; out?: boolean; percent?: number };

/** Ô "Đọc truyện"; null khi Backend không trả đủ số. */
function readsStatus({ benefits, newLibraryStoriesUsed: used }: MyQuotaDto): Reads | null {
  const limit = benefits?.weeklyNewLibraryStories;
  if (!benefits || typeof used !== 'number' || limit === undefined) return null;
  if (limit === null) return { status: 'Không giới hạn' };
  const countsReads = benefits.libraryLimitRule === 'Reads' || benefits.libraryLimitRule === 'Opens';
  const left = limit - used;
  return {
    out: left <= 0,
    percent: limit > 0 ? Math.min(100, (used / limit) * 100) : 100,
    status: left > 0 ? `Còn ${left} ${countsReads ? 'lượt' : 'truyện mới'}` : 'Hết lượt',
    lines: [countsReads ? `Đã đọc ${used}/${limit} lần` : `Truyện mới: ${used}/${limit}`, `Làm mới ngày ${formatVnDate(benefits.newLibraryStoriesResetsAt)}`],
  };
}

/** Lượt AI đến từ đâu và dùng đến khi nào, mỗi phần một dòng; chưa có gói và không mua thêm thì không cần tách. */
function aiLines({ plan, totalRemaining, cycleCredits, addOnCredits, addOnCreditsExpiresAt }: MyQuotaDto): string[] {
  if (totalRemaining <= 0 || (!plan && addOnCredits <= 0)) return [];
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

/** Một ô lượt trên dải; `canBuy` = đã hết lượt và có gói bổ sung mua được ngay. */
function Credit({ icon: Icon, title, status, lines = [], canBuy, children }: { icon: LucideIcon; title: string; status?: string; lines?: string[]; canBuy: boolean; children?: ReactNode }) {
  return <div className="pp-credit">
    <span className="pp-credit-title"><Icon aria-hidden />{title}</span>
    {status && <b>{status}</b>}
    {children}
    {lines.length > 0 && <ul>{lines.map((line) => <li key={line}>{line}</li>)}</ul>}
    {canBuy && <button type="button" className="btn btn-gold" aria-label={`Xem gói bổ sung cho ${title}`} onClick={goToAddOns}>Mua thêm<ArrowDown className="ic" aria-hidden /></button>}
  </div>;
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
};

/** Dải "Gói đang dùng": tên gói, hạn, lượt truyện AI và lượt đọc còn lại. */
export default function CurrentPlanBand({ quota, kind, hint, canBuyAi, canBuyReads }: Props) {
  const waiting = quota ? undefined : '…';
  const reads = quota ? readsStatus(quota) : null;
  return <section className="pp-now" aria-label="Gói đang dùng">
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
    <Credit icon={BookOpen} title="Đọc truyện" status={reads?.status ?? waiting} lines={reads?.lines} canBuy={!!reads?.out && canBuyReads}>
      {reads?.percent !== undefined && <span className="pp-bar" aria-hidden="true"><i style={{ width: `${reads.percent}%` }} /></span>}
    </Credit>
    {hint && <p>{hint}</p>}
  </section>;
}
