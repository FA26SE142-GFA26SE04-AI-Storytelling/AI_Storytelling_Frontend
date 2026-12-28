import type { PagedResult, ParentAccountDetailDto, ParentAccountDto } from "@/app/types/backendContracts";
import { apiQuery, apiRequest } from "./apiClient";

export type ParentAccountStatus = "Registered" | "Active" | "Suspended";
export type ParentPlanFilter = "Free" | "Reading" | "Creative";

const PARENTS = "/admin/parents";

export const adminParentService = {
  list: (q: { status?: ParentAccountStatus; plan?: ParentPlanFilter; hasChildren?: boolean; search?: string; pageIndex: number; pageSize: number }) =>
    apiRequest<PagedResult<ParentAccountDto>>(`${PARENTS}${apiQuery(q)}`, "Không tải được danh sách tài khoản phụ huynh."),
  get: (id: number) =>
    apiRequest<ParentAccountDetailDto>(`${PARENTS}/${id}`, "Không tải được thông tin tài khoản phụ huynh."),
  lock: (id: number, reason: string) =>
    apiRequest<ParentAccountDto>(`${PARENTS}/${id}/lock`, "Không khóa được tài khoản phụ huynh.", { method: "POST", body: { reason } }),
  unlock: (id: number) =>
    apiRequest<ParentAccountDto>(`${PARENTS}/${id}/unlock`, "Không mở khóa được tài khoản phụ huynh.", { method: "POST" }),
};
