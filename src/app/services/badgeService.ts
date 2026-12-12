import type { PagedResult } from '@/app/types/backendContracts';
import { apiQuery, apiRequest } from './apiClient';

/** Theo BadgeDefinitionStatus của backend; bị từ chối thì quay về Draft kèm rejectionReason. */
export type BadgeStatus = 'Draft' | 'PendingApproval' | 'Active' | 'Retired';

export interface BadgeDefinition {
  id: number;
  code: string;
  name: string;
  description: string;
  howToEarn: string;
  /** Link ký có hạn; null khi chưa có ảnh. */
  iconUrl: string | null;
  criteriaType: string;
  threshold: number;
  displayOrder: number;
  status: BadgeStatus;
  /** Số bé đã nhận huy hiệu này. */
  earnedCount: number;
  submittedAt: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  retiredAt: string | null;
  createdAt: string;
  updatedAt: string | null;
}

export interface BadgeWriteRequest {
  code: string;
  name: string;
  description: string;
  howToEarn: string;
  criteriaType: string;
  threshold: number;
  displayOrder: number;
}

export interface BadgeCriteriaType { code: string; name: string; minThreshold: number; maxThreshold: number }

export interface BadgeListFilter { status?: BadgeStatus | ''; criteriaType?: string; pageIndex?: number; pageSize?: number }

const FALLBACK = 'Không thực hiện được thao tác huy hiệu.';
const LIST_FALLBACK = 'Không tải được danh sách huy hiệu.';
const listQuery = (f: BadgeListFilter) => apiQuery({ status: f.status, criteriaType: f.criteriaType, pageIndex: f.pageIndex ?? 1, pageSize: f.pageSize ?? 10 });

/** Moderator soạn huy hiệu và gửi duyệt (quyền badge.manage). */
export const moderatorBadgeService = {
  list: (f: BadgeListFilter, signal?: AbortSignal) => apiRequest<PagedResult<BadgeDefinition>>(`/moderation/badges${listQuery(f)}`, LIST_FALLBACK, { signal }),
  criteriaTypes: () => apiRequest<BadgeCriteriaType[]>('/moderation/badges/criteria-types', 'Không tải được loại điều kiện.'),
  create: (body: BadgeWriteRequest) => apiRequest<BadgeDefinition>('/moderation/badges', FALLBACK, { method: 'POST', body }),
  update: (id: number, body: BadgeWriteRequest) => apiRequest<BadgeDefinition>(`/moderation/badges/${id}`, FALLBACK, { method: 'PUT', body }),
  remove: (id: number) => apiRequest<null>(`/moderation/badges/${id}`, FALLBACK, { method: 'DELETE' }),
  uploadIcon: (id: number, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return apiRequest<BadgeDefinition>(`/moderation/badges/${id}/icon`, 'Chưa tải được ảnh huy hiệu.', { method: 'POST', form });
  },
  submit: (id: number) => apiRequest<BadgeDefinition>(`/moderation/badges/${id}/submit-approval`, FALLBACK, { method: 'POST' }),
};

/** Admin duyệt, từ chối và ngừng huy hiệu (quyền badge.approve). */
export const adminBadgeService = {
  list: (f: BadgeListFilter, signal?: AbortSignal) => apiRequest<PagedResult<BadgeDefinition>>(`/admin/badges${listQuery(f)}`, LIST_FALLBACK, { signal }),
  decide: (id: number, approved: boolean, reason?: string) =>
    apiRequest<BadgeDefinition>(`/admin/badges/${id}/decision`, FALLBACK, { method: 'POST', body: { approved, reason: reason ?? null } }),
  retire: (id: number, reason?: string) =>
    apiRequest<BadgeDefinition>(`/admin/badges/${id}/retire`, FALLBACK, { method: 'POST', body: { reason: reason ?? null } }),
};
