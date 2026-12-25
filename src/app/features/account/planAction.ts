import { addOnConfirm, addOnValidity } from './addOnText';
import type { MyQuotaDto, SubscriptionPlanDto } from '@/app/types/backendContracts';

const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');
const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

/** Phần của quota cần để biết gói mua lần này bắt đầu khi nào; Creator không có `benefits`. */
export type CurrentPlan = Pick<MyQuotaDto, 'plan' | 'nextPlan' | 'benefits' | 'newLibraryStoriesUsed'> & Partial<Pick<MyQuotaDto, 'totalRemaining'>>;

export type PlanAction = {
  label: string;
  /** Câu xác nhận của Creator (hộp chữ chung). */
  confirm: string;
  /** Ô ngày trong hộp xác nhận của phụ huynh; không có = không biết nên không hứa. */
  when?: { title: string; note?: string; now?: boolean };
  /** Đã hết lượt AI mà gói mua lần này chưa bắt đầu ngay: báo khi nào mới có lượt. */
  aiWait?: string;
  /** Câu ở màn thanh toán thành công, chỉ có khi gói vừa mua chưa bắt đầu ngay. */
  paid?: string;
};

/** Hạn mức được chốt lúc mua, nên gói đang bán có thể ít lượt đọc hơn chu kỳ đang dùng: phải báo trước khi trả tiền. */
export function libraryDropNote(plan: SubscriptionPlanDto, quota: MyQuotaDto | null): string {
  const next = plan.benefits?.weeklyNewLibraryStories;
  const current = quota?.benefits;
  if (!quota?.plan || typeof next !== 'number' || current?.newLibraryStoriesPeriod !== 'Cycle') return '';

  const limit = current.weeklyNewLibraryStories;
  if (limit !== null) {
    // Cách tính cũ đếm truyện mới chứ không đếm lượt đọc, hai con số không so được với nhau.
    const countsReads = current.libraryLimitRule === 'Reads' || current.libraryLimitRule === 'Opens';
    if (!countsReads || next >= limit - (current.addOnLibraryStories ?? 0)) return '';
  }

  const now = limit === null ? 'không giới hạn' : `${limit - (current.addOnLibraryStories ?? 0)} lượt`;
  return `Chu kỳ mới có ${next} lượt đọc thư viện, thay vì ${now} như hiện tại.`;
}

/** Gói mới có ít hồ sơ bé hơn gói đang dùng (không tính phần gói mua thêm) thì cũng phải báo trước khi trả tiền. */
export function profileDropNote(plan: SubscriptionPlanDto, quota: MyQuotaDto | null): string {
  const next = plan.benefits?.maxChildProfiles;
  const current = quota?.benefits?.maxChildProfiles;
  if (!quota?.plan || typeof next !== 'number' || typeof current !== 'number') return '';
  const base = current - (quota.benefits?.addOnChildProfiles ?? 0);
  return next < base ? `Gói mới có tối đa ${next} hồ sơ bé, thay vì ${base} như hiện tại.` : '';
}

/** Mua gói tháng này là gì so với gói đang dùng. Backend cũ chưa trả `changeType` thì suy từ loại gói. */
export function changeOf(plan: SubscriptionPlanDto, cur: CurrentPlan['plan'] | undefined): NonNullable<SubscriptionPlanDto['changeType']> {
  if (plan.changeType) return plan.changeType;
  if (!cur) return 'New';
  if (cur.planType === plan.planType) return 'Renew';
  return cur.planType === 'Reading' && plan.planType === 'Creative' ? 'Upgrade' : 'Switch';
}

/** Câu sau khi trả tiền cho gói chưa bắt đầu ngay. `moment` là "ngày" hoặc "lúc", nối vào "dùng được từ … đó". */
function startNote(plan: SubscriptionPlanDto, starts: string, moment: 'ngày' | 'lúc'): string {
  return `${starts}${plan.aiCredits > 0 ? `; ${plan.aiCredits} lượt truyện AI của gói dùng được từ ${moment} đó` : ''}.`;
}

/** Nút, câu xác nhận và ngày bắt đầu của một gói, tuỳ gói đang dùng. */
export function action(plan: SubscriptionPlanDto, quota: CurrentPlan | null, quotaHidden = false): PlanAction {
  if (plan.planType === 'CreatorPack') return { label: 'Mua gói', confirm: `Mua ${plan.name} (${money(plan.priceVnd)}): thêm ${plan.aiCredits} lượt tạo truyện AI và ${plan.submitCredits ?? 0} lượt gửi duyệt, không hết hạn.` };
  const cur = quota?.plan;
  const price = money(plan.priceVnd);
  if (plan.planType === 'AddOn') return { label: 'Mua thêm', confirm: addOnConfirm(plan, cur?.endAt ?? null), when: addOnValidity(plan, cur?.endAt ?? null) };
  const change = changeOf(plan, cur);
  // Không xem được gói hiện tại thì không biết là đăng ký mới hay gia hạn: không hứa ngày bắt đầu.
  if (quotaHidden || (!cur && change !== 'New')) return { label: 'Mua gói', confirm: `Mua ${plan.name} (${price}).` };
  if (!cur || change === 'New') return { label: 'Đăng ký', confirm: `Đăng ký ${plan.name} (${price}/tháng). Gói bắt đầu ngay khi thanh toán thành công.`,
    when: { title: 'Dùng ngay khi thanh toán xong', note: 'Không tự gia hạn, không tự trừ tiền', now: true } };
  if (change === 'Upgrade') return { label: 'Nâng cấp', confirm: `Nâng lên ${plan.name} (${price}): bắt đầu ngay khi thanh toán xong. Số ngày còn lại của ${cur.planName} không được quy đổi.`,
    when: { title: 'Dùng ngay khi thanh toán xong', note: `Số ngày còn lại của ${cur.planName} không được quy đổi`, now: true } };

  const end = day(quota?.nextPlan?.endAt ?? cur.endAt);
  const used = quota?.newLibraryStoriesUsed;
  const limit = quota?.benefits?.weeklyNewLibraryStories;
  const hasCycleLimit = limit != null && quota?.benefits?.newLibraryStoriesPeriod === 'Cycle';
  const readsUsedUp = !quota?.nextPlan && hasCycleLimit && typeof used === 'number' && used >= limit;
  // Backend mở sớm chu kỳ ngay lúc thanh toán chỉ khi gói vừa mua thuộc loại Gói Đọc; gói khác mở ở lần bé mở truyện kế tiếp.
  const startsNow = readsUsedUp && plan.planType === 'Reading';
  const aiWait = (label: string, moment: string) => (quota?.totalRemaining !== undefined && quota.totalRemaining <= 0 && plan.aiCredits > 0
    ? `${label} xong, ${moment} mới có ${plan.aiCredits} lượt mới.` : undefined);
  const usedUpNote = 'Bạn đã dùng hết lượt đọc thư viện';
  const nowWhen = { title: 'Bắt đầu ngay khi thanh toán xong', note: usedUpNote, now: true };

  if (change === 'Renew') {
    const base = { label: 'Gia hạn', confirm: `Gia hạn ${plan.name} (${price}): chu kỳ mới bắt đầu sau ngày ${end}, lượt hiện tại giữ nguyên.` };
    if (startsNow) return { ...base, when: nowWhen };
    if (readsUsedUp) return { ...base,
      when: { title: 'Bắt đầu khi bé mở truyện thư viện tiếp theo', note: usedUpNote },
      aiWait: aiWait('Gia hạn', 'khi bé mở truyện thư viện tiếp theo'),
      paid: startNote(plan, 'Chu kỳ mới bắt đầu khi bé mở truyện thư viện tiếp theo', 'lúc') };
    return { ...base,
      when: { title: `Bắt đầu từ ${end}`, note: `Lượt hiện tại giữ nguyên đến ngày đó.${hasCycleLimit ? ' Hết lượt đọc sớm hơn thì chu kỳ mới bắt đầu ngay.' : ''}` },
      aiWait: aiWait('Gia hạn', `đến ${end}`),
      paid: startNote(plan, `Chu kỳ mới bắt đầu từ ngày ${end}`, 'ngày') };
  }
  const base = { label: 'Chuyển gói', confirm: `Chuyển sang ${plan.name} (${price}): bắt đầu sau khi gói hiện tại hết hạn ngày ${end}.` };
  if (startsNow) return { ...base, when: nowWhen };
  return { ...base,
    when: { title: `Bắt đầu từ ${end}`, note: 'Gói hiện tại vẫn dùng đến ngày đó' },
    aiWait: aiWait('Chuyển gói', `đến ${end}`),
    paid: startNote(plan, `${plan.name} bắt đầu từ ngày ${end}`, 'ngày') };
}
