import { formatVnDate } from '@/app/features/events/eventTime';
import type { SubscriptionPlanDto } from '@/app/types/backendContracts';

const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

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
 * không có thì dùng ngày kết thúc gói hiện tại (`currentEndAt`) như trước.
 */
export function addOnConfirm(plan: SubscriptionPlanDto, currentEndAt: string | null): string {
  const until = plan.addOnExpiresAt
    ? `, hết hạn cùng gói ngày ${formatVnDate(plan.addOnExpiresAt)}`
    : currentEndAt ? `, hết hạn cùng gói ngày ${new Date(currentEndAt).toLocaleDateString('vi-VN')}` : '';
  return `Mua ${plan.name} (${money(plan.priceVnd)}): thêm ${addOnParts(plan).join(', ')}${until}.`;
}
