import { formatVnDate } from '@/app/features/events/eventTime';
import type { SubscriptionPlanDto } from '@/app/types/backendContracts';

const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

/** Loại gói bổ sung, quyết định hình và thứ tự; gói chỉ thêm hồ sơ hoặc trợ lý viết là 'other'. */
export function addOnKind(plan: SubscriptionPlanDto): 'ai' | 'reads' | 'other' {
  if (plan.aiCredits > 0) return 'ai';
  return (plan.addOnBenefits?.libraryStories ?? 0) > 0 ? 'reads' : 'other';
}

/** Phần gói bổ sung cộng thêm, viết gọn cho thẻ; hộp xác nhận vẫn dùng câu đầy đủ. */
export function addOnTitle(plan: SubscriptionPlanDto): string {
  const a = plan.addOnBenefits;
  const parts = [
    plan.aiCredits > 0 && `${plan.aiCredits} truyện AI`,
    a && a.libraryStories > 0 && `${a.libraryStories} lượt đọc`,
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

/**
 * Câu xác nhận trước khi mua Gói bổ sung. Ngày hết hạn lấy từ `addOnExpiresAt` của Backend;
 * không có thì dùng ngày kết thúc gói hiện tại (`currentEndAt`) như trước. Lượt AI có `aiCreditsValidDays` thì ghi hạn riêng.
 */
export function addOnConfirm(plan: SubscriptionPlanDto, currentEndAt: string | null): string {
  const endDay = plan.addOnExpiresAt
    ? formatVnDate(plan.addOnExpiresAt)
    : currentEndAt ? new Date(currentEndAt).toLocaleDateString('vi-VN') : '';
  const parts = addOnParts(plan);
  const intro = `Mua ${plan.name} (${money(plan.priceVnd)}): thêm ${parts.join(', ')}`;
  if (plan.aiCreditsValidDays && plan.aiCredits > 0) {
    const validity = `dùng trong ${plan.aiCreditsValidDays} ngày từ lúc thanh toán`;
    if (parts.length === 1) return `${intro}, ${validity}.`;
    return `${intro}. Lượt truyện AI ${validity}; phần còn lại hết hạn cùng gói${endDay && ` ngày ${endDay}`}.`;
  }
  return `${intro}${endDay && `, hết hạn cùng gói ngày ${endDay}`}.`;
}

/** Hạn dùng của Gói bổ sung cho ô ngày trong hộp xác nhận; cùng quy tắc với `addOnConfirm`. */
export function addOnValidity(plan: SubscriptionPlanDto, currentEndAt: string | null): { title: string; note?: string } {
  const end = plan.addOnExpiresAt ? formatVnDate(plan.addOnExpiresAt) : currentEndAt ? new Date(currentEndAt).toLocaleDateString('vi-VN') : '';
  const withPlan = `ết hạn cùng gói ${end ? `ngày ${end}` : 'hiện tại'}`;
  if (!plan.aiCreditsValidDays || plan.aiCredits <= 0) return { title: `H${withPlan}` };
  const validity = `ùng trong ${plan.aiCreditsValidDays} ngày từ lúc thanh toán`;
  return addOnParts(plan).length === 1 ? { title: `D${validity}` } : { title: `Lượt truyện AI d${validity}`, note: `Phần còn lại h${withPlan}` };
}
