import type { CreatorCreditBalanceDto, QuotaPlanDto, SubscriptionPlanDto } from '@/app/types/backendContracts';
import { addOnKind } from './addOnText';

export type CreatorFeature = { key: string; /** Con số in đậm đứng trước chữ. */ count?: string; text: string; none?: boolean };

/** Gói tháng hoặc gói mua một lần (Backend cũ) của Creator; gói bổ sung không tính. */
export const isCreatorPlan = ({ planType }: SubscriptionPlanDto) => planType === 'CreatorMonthly' || planType === 'CreatorPack';

/** Hình và câu ngắn suy từ quyền lợi chứ không theo tên gói, để Admin thêm hay đổi tên gói vẫn đúng. */
export const creatorLook = ({ aiCredits }: SubscriptionPlanDto): { kind: 'create' | 'submit'; suits: string } => (aiCredits > 0
  ? { kind: 'create', suits: 'Viết truyện cùng AI' }
  : { kind: 'submit', suits: 'Tự viết, gửi duyệt nhiều' });

/** Quyền lợi trên thẻ gói và trong hộp xác nhận. */
export function creatorFeatures({ planType, aiCredits, submitCredits = 0 }: SubscriptionPlanDto): CreatorFeature[] {
  if (planType === 'CreatorPack') return [
    { key: 'ai', count: `+${aiCredits}`, text: 'lượt tạo truyện AI' },
    { key: 'submit', count: `+${submitCredits}`, text: 'lượt gửi duyệt' },
  ];
  return [
    aiCredits > 0 ? { key: 'ai', count: String(aiCredits), text: 'truyện AI mỗi tháng' } : { key: 'ai', text: 'Không kèm truyện AI', none: true },
    ...(submitCredits > 0 ? [{ key: 'submit', count: String(submitCredits), text: 'lượt gửi duyệt mỗi tháng' }] : []),
    { key: 'expiry', text: 'Lượt chưa dùng hết hạn cùng gói' },
  ];
}

/** Lượt còn lại theo nguồn; phần bằng 0 hoặc Backend cũ chưa trả thì ẩn. */
export function creditLines(balance: CreatorCreditBalanceDto): string[] {
  const sources: [string, number][] = [
    ['Trong gói', balance.planRemaining ?? 0],
    ['Mua thêm', balance.addOnRemaining ?? 0],
    ['Đã mua, không hết hạn', balance.purchasedRemaining],
    ['Khác', balance.otherRemaining],
  ];
  return [
    ...(balance.monthlyAllowance > 0 ? [`Miễn phí tháng này: ${balance.monthlyRemaining}/${balance.monthlyAllowance}`] : []),
    ...sources.filter(([, count]) => count > 0).map(([source, count]) => `${source}: ${count}`),
  ];
}

/** Mọi gói tháng của Creator cùng một loại nên Backend cũ (chưa trả `changeType`) phải so tên gói. */
export const isCurrentCreatorPlan = ({ changeType, name }: SubscriptionPlanDto, current: QuotaPlanDto | null | undefined): boolean =>
  (changeType ? changeType === 'Renew' : current?.planName === name);

/** Như `addOnKind`, thêm loại lượt gửi duyệt mà chỉ Creator mua được. */
export function creatorAddOnKind(plan: SubscriptionPlanDto): ReturnType<typeof addOnKind> | 'submits' {
  const kind = addOnKind(plan);
  const extra = plan.addOnBenefits;
  return kind === 'other' && (plan.submitCredits ?? 0) > 0 && !extra?.childProfiles && !extra?.writingAssistPerDay ? 'submits' : kind;
}
