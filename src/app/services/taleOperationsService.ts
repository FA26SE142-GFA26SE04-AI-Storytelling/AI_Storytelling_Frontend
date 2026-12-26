import { apiQuery, apiRequest } from './apiClient';
import { systemSettingService } from './systemSettingService';

export type TalePeriod = '24h' | '7d' | '30d';
/** Running: đang hoạt động; PausedByAdmin: Admin đã tắt; NotDeployed: cấu hình deploy chưa mở, Admin không bật được. */
export type TaleState = 'Running' | 'PausedByAdmin' | 'NotDeployed';
export type TaleUnansweredReason = 'NotReachedYet' | 'NotInStory' | 'AiFailed' | 'Rejected' | 'Other';

/** Theo TaleOperationsDto của Backend: chỉ có số đếm, không có lời của bé hay câu truyện. */
export interface TaleOperations {
  state: TaleState;
  /** Công tắc của Admin, chưa tính cấu hình deploy. */
  enabled: boolean;
  /** Gửi lại khi đổi công tắc; Backend trả 409 nếu người khác đã đổi trước. */
  version: number;
  lastChange: { changedByName: string | null; changedAt: string; reason: string | null } | null;
  period: TalePeriod;
  turns: number;
  answered: number;
  /** Null khi chưa có lượt nói nào. */
  medianReplyMs: number | null;
  unanswered: { reason: TaleUnansweredReason; count: number }[];
}

const SWITCH_KEY = 'Tale_Enabled';

/** Quản lý trợ lý kể chuyện, chỉ Administrator có quyền `system.setting.manage`. */
export const taleOperationsService = {
  get: (period: TalePeriod) => apiRequest<TaleOperations>(`/admin/tale-operations${apiQuery({ period })}`, 'Không tải được hoạt động trợ lý kể chuyện.'),
  setEnabled: (enabled: boolean, version: number, reason: string) => systemSettingService.update(SWITCH_KEY, { value: enabled ? 1 : 0, version, reason }),
  history: (pageIndex: number) => systemSettingService.history(SWITCH_KEY, pageIndex),
};
