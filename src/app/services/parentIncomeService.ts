import type {
  AdminParentIncomeApplication, ParentIncomeApplicationStatus, ParentIncomeEnrollment, ParentIncomeInput,
} from '@/app/types/parentIncome';
import type { PagedResult } from '@/app/types/story';
import { apiQuery, apiRequest } from './apiClient';

/** Phụ huynh đăng ký nhận thu nhập từ truyện chia sẻ; việc này không ảnh hưởng tới duyệt truyện. */
export const parentIncomeService = {
  enrollment: () => apiRequest<ParentIncomeEnrollment>('/parent/income-enrollment', 'Không tải được trạng thái nhận thu nhập.'),
  submit: (input: ParentIncomeInput) =>
    apiRequest<ParentIncomeEnrollment>('/parent/income-enrollment', 'Không gửi được đơn.', { method: 'POST', body: input }),
};

const APPS = '/admin/parent-income-applications';
const ACCOUNTS = '/admin/parent-income-accounts';

/** Admin xử lý đơn, tạm dừng hoặc mở lại việc tính tiền cho phụ huynh. */
export const parentIncomeAdminService = {
  applications: (q: { status?: ParentIncomeApplicationStatus; pageIndex?: number; pageSize?: number } = {}) =>
    apiRequest<PagedResult<AdminParentIncomeApplication>>(`${APPS}${apiQuery(q)}`, 'Không tải được danh sách đơn nhận thu nhập.'),
  application: (id: number) => apiRequest<AdminParentIncomeApplication>(`${APPS}/${id}`, 'Không tải được đơn nhận thu nhập.'),
  approve: (id: number) => apiRequest<AdminParentIncomeApplication>(`${APPS}/${id}/approve`, 'Không duyệt được đơn.', { method: 'POST' }),
  reject: (id: number, reason: string) =>
    apiRequest<AdminParentIncomeApplication>(`${APPS}/${id}/reject`, 'Không từ chối được đơn.', { method: 'POST', body: { reason } }),
  suspend: (userId: number, reason: string) =>
    apiRequest<AdminParentIncomeApplication>(`${ACCOUNTS}/${userId}/suspend`, 'Không tạm dừng được thu nhập.', { method: 'POST', body: { reason } }),
  resume: (userId: number) =>
    apiRequest<AdminParentIncomeApplication>(`${ACCOUNTS}/${userId}/resume`, 'Không mở lại được thu nhập.', { method: 'POST' }),
};
