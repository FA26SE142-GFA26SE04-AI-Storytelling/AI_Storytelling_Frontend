import type { AdminSubscriptionPlanDto, UpdateSubscriptionPlanRequestDto } from '@/app/types/backendContracts';

/** `GET /Payment/admin/plans`: ngoài các trường cũ còn có đối tượng mua và số lượt gửi duyệt (gói của Creator). */
export type AdminPlan = AdminSubscriptionPlanDto & {
  audience?: 'User' | 'Creator' | string;
  submitCredits?: number;
};

/** `PUT /Payment/admin/plans/{id}`: `submitCredits` bỏ trống thì Backend giữ nguyên. */
export type UpdatePlanRequest = UpdateSubscriptionPlanRequestDto & { submitCredits?: number };
