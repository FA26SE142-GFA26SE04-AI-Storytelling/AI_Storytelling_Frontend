import type { PagedResult } from '@/app/types/backendContracts';
import { apiQuery, apiRequest } from './apiClient';

/** Theo SystemSettingDto của Backend. `min`/`max` là khoảng được nhập lúc này. */
export interface SystemSetting {
  key: string;
  group: string;
  groupLabel: string;
  name: string;
  description: string;
  usedFor: string;
  affectedRoles: { code: string; name: string }[];
  dataType: string;
  unit: string;
  value: number;
  defaultValue: number;
  min: number;
  max: number;
  version: number;
  historyCount: number;
  updatedAt: string;
  /** Null khi giá trị do hệ thống tạo. */
  updatedByName: string | null;
}

export interface SystemSettingHistory {
  version: number;
  oldValue: number | null;
  newValue: number;
  reason: string | null;
  changedByName: string | null;
  changedAt: string;
}

const root = '/admin/system-settings';

/** Cấu hình vận hành, chỉ Administrator có quyền `system.setting.manage`. */
export const systemSettingService = {
  list: () => apiRequest<SystemSetting[]>(root, 'Không tải được cấu hình hệ thống.'),
  /** `version` là phiên bản đang xem; Backend trả 409 nếu người khác đã sửa trước. */
  update: (key: string, body: { value: number; version: number; reason: string }) =>
    apiRequest<SystemSetting>(`${root}/${encodeURIComponent(key)}`, 'Không lưu được cấu hình.', { method: 'PUT', body }),
  history: (key: string, pageIndex = 1) =>
    apiRequest<PagedResult<SystemSettingHistory>>(`${root}/${encodeURIComponent(key)}/history${apiQuery({ pageIndex, pageSize: 10 })}`, 'Không tải được lịch sử cấu hình.'),
};
