import { formatVnDate } from '@/app/features/events/eventTime';
import type { SubscriptionPlanDto } from '@/app/types/backendContracts';

const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

/** Loại gói bổ sung, quyết định hình và thứ tự; gói chỉ thêm hồ sơ hoặc trợ lý viết là 'other'. */
export function addOnKind(plan: SubscriptionPlanDto): 'ai' | 'reads' | 'submits' | 'other' {
  const a = plan.addOnBenefits;
  if (plan.aiCredits > 0) return 'ai';
  if ((a?.libraryStories ?? 0) > 0) return 'reads';
  return (plan.submitCredits ?? 0) > 0 && !a?.childProfiles && !a?.writingAssistPerDay ? 'submits' : 'other';
}

/** Phần gói bổ sung cộng thêm, viết gọn cho thẻ; hộp xác nhận vẫn dùng câu đầy đủ. */
export function addOnTitle(plan: SubscriptionPlanDto): string {
  const a = plan.addOnBenefits;
  const parts = [
    plan.aiCredits > 0 && `${plan.aiCredits} truyện AI`,
    a && a.libraryStories > 0 && `${a.libraryStories} lượt đọc`,
    (plan.submitCredits ?? 0) > 0 && `${plan.submitCredits} lượt gửi duyệt`,
    a && a.childProfiles > 0 && `${a.childProfiles} hồ sơ bé`,
    a && a.writingAssistPerDay > 0 && `${a.writingAssistPerDay} lượt trợ lý viết mỗi ngày`,
  ].filter(Boolean);
  return parts.length > 0 ? `Thêm ${parts.join(', ')}` : plan.name;
}

/** Các phần Gói bổ sung cộng thêm (chỉ phần > 0), theo thứ tự hiện trên thẻ gói. */
export function addOnParts(plan: SubscriptionPlanDto): string[] {
  const a = plan.addOnBenefits;
  const items: string[] = [];
  if (a && a.childProfiles > 0) items.push(`${a.childProfiles} hồ sơ trẻ`);
  if (a && a.libraryStories > 0) items.push(`${a.libraryStories} lượt đọc thư viện trong chu kỳ`);
  if (a && a.writingAssistPerDay > 0) items.push(`${a.writingAssistPerDay} lượt trợ lý viết mỗi ngày`);
  if (plan.aiCredits > 0) items.push(`${plan.aiCredits} lượt tạo truyện AI`);
  if ((plan.submitCredits ?? 0) > 0) items.push(`${plan.submitCredits} lượt gửi duyệt`);
  return items;
}

/** Quyền lợi trên thẻ Gói bổ sung; `addOnExpiresAt` có thì ghi rõ ngày hết hạn. */
export function addOnBenefitLines(plan: SubscriptionPlanDto): string[] {
  const expiry = plan.addOnExpiresAt
    ? `Hết hạn cùng chu kỳ gói hiện tại (ngày ${formatVnDate(plan.addOnExpiresAt)})`
    : 'Hết hạn cùng chu kỳ gói hiện tại';
  return [...addOnParts(plan).map((p) => `Thêm ${p}`), 'Chỉ mua khi đang có gói', expiry];
}

/** Hạn của các phần dùng theo số ngày từ lúc thanh toán (lượt AI, lượt gửi duyệt); null khi cả gói hết hạn cùng chu kỳ. */
function ownValidity(plan: SubscriptionPlanDto): { text: string; coversAll: boolean } | null {
  const own = [
    { name: 'lượt truyện AI', credits: plan.aiCredits, days: plan.aiCreditsValidDays },
    { name: 'lượt gửi duyệt', credits: plan.submitCredits ?? 0, days: plan.submitCreditsValidDays },
  ].filter((part) => part.credits > 0 && part.days);
  if (own.length === 0) return null;
  const coversAll = own.length === addOnParts(plan).length;
  const days = [...new Set(own.map((part) => part.days))];
  const lasts = (n: typeof days[number]) => `dùng trong ${n} ngày từ lúc thanh toán`;
  // Cả gói chung một hạn thì không cần nhắc lại tên từng phần.
  if (coversAll && days.length === 1) return { text: lasts(days[0]), coversAll };
  return { text: days.map((n) => `${own.filter((part) => part.days === n).map((part) => part.name).join(' và ')} ${lasts(n)}`).join('; '), coversAll };
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Câu xác nhận trước khi mua Gói bổ sung. Ngày hết hạn lấy từ `addOnExpiresAt` của Backend;
 * không có thì dùng ngày kết thúc gói hiện tại (`currentEndAt`) như trước. Phần có số ngày riêng thì ghi hạn riêng.
 */
export function addOnConfirm(plan: SubscriptionPlanDto, currentEndAt: string | null): string {
  const endDay = plan.addOnExpiresAt
    ? formatVnDate(plan.addOnExpiresAt)
    : currentEndAt ? new Date(currentEndAt).toLocaleDateString('vi-VN') : '';
  const intro = `Mua ${plan.name} (${money(plan.priceVnd)}): thêm ${addOnParts(plan).join(', ')}`;
  const own = ownValidity(plan);
  if (!own) return `${intro}${endDay && `, hết hạn cùng gói ngày ${endDay}`}.`;
  if (own.text.startsWith('dùng')) return `${intro}, ${own.text}.`;
  return `${intro}. ${capitalize(own.text)}${own.coversAll ? '' : `; phần còn lại hết hạn cùng gói${endDay && ` ngày ${endDay}`}`}.`;
}

/** Hạn dùng của Gói bổ sung cho ô ngày trong hộp xác nhận; cùng quy tắc với `addOnConfirm`. */
export function addOnValidity(plan: SubscriptionPlanDto, currentEndAt: string | null): { title: string; note?: string } {
  const end = plan.addOnExpiresAt ? formatVnDate(plan.addOnExpiresAt) : currentEndAt ? new Date(currentEndAt).toLocaleDateString('vi-VN') : '';
  const withPlan = `hết hạn cùng gói ${end ? `ngày ${end}` : 'hiện tại'}`;
  const own = ownValidity(plan);
  if (!own) return { title: capitalize(withPlan) };
  return { title: capitalize(own.text), ...(!own.coversAll && { note: `Phần còn lại ${withPlan}` }) };
}
