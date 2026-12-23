"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import "@/app/styles/features/staff/permissions.css";
import { accessControlService as api } from "@/app/services/accessControlService";
import type { PermissionDto, RoleDto, RolePermissionsDto } from "@/app/types/accessControl";
import { useUrlQuery } from "@/app/lib/urlQuery";
import { useLeaveGuard } from "@/app/lib/leaveGuard";
import PermissionMatrixView from "./PermissionMatrixView";
import RolePermissionEditor, { confirmDiscard } from "./RolePermissionEditor";
import { Page, type Note } from "./ui";

type Tab = "matrix" | "edit";

/** Phân quyền: ma trận mọi role người lớn và trang chỉnh quyền từng role (chỉ thu hoặc trả lại quyền mặc định). */
export default function AdminPermissions() {
  const [catalog, setCatalog] = useState<PermissionDto[]>([]);
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [byRole, setByRole] = useState<Record<string, RolePermissionsDto>>({});
  const [query, setQuery] = useUrlQuery();
  const tab: Tab = query.get("tab") === "edit" ? "edit" : "matrix";
  const setTab = (t: Tab) => setQuery({ tab: t === "matrix" ? null : t });
  const [roleCode, setRoleCode] = useState("Moderator");
  const [note, setNote] = useState<Note>(null);
  const [loading, setLoading] = useState(true);

  // Lỗi tải hiện tại chỗ kèm nút Tải lại: trang không còn trống khi phiên vừa hết hạn hay mạng chập chờn.
  const load = useCallback(async () => {
    setLoading(true);
    setNote(null);
    const fail = (text: string) => { setNote({ ok: false, text }); setLoading(false); };
    const [p, r] = await Promise.all([api.permissions(), api.roles()]);
    if (!p.success || !p.data) return fail(p.message);
    if (!r.success || !r.data) return fail(r.message);
    const all = await Promise.all(r.data.map((role) => api.rolePermissions(role.code)));
    const failed = all.find((x) => !x.success || !x.data);
    if (failed) return fail(failed.message);
    setLoading(false);
    setCatalog(p.data);
    setRoles(r.data);
    setByRole(Object.fromEntries(all.map((x) => [x.data!.roleCode, x.data!])));
  }, []);

  useEffect(() => { void load(); }, [load]);

  const dirty = useRef(false);
  const onDirtyChange = useCallback((value: boolean) => { dirty.current = value; }, []);
  const roleName = roles.find((r) => r.code === roleCode)?.name ?? roleCode;
  const mayLeave = useCallback(async () => !dirty.current || (await confirmDiscard(roleName)), [roleName]);
  useLeaveGuard(mayLeave);
  const showMatrix = async () => {
    if (await mayLeave()) setTab("matrix");
  };
  const openRole = (code: string) => { setRoleCode(code); setTab("edit"); };
  const saved = (data: RolePermissionsDto) => setByRole((prev) => ({ ...prev, [data.roleCode]: data }));

  return (
    <Page title="Phân quyền">
      {note && (
        <div className="notice err perm-error" role="alert" data-inline-notice>
          <span>{note.text}</span>
          <button className="btn btn-g" onClick={() => void load()}><RefreshCw className="ic" />Tải lại</button>
        </div>
      )}
      <div className="st-card perm-card">
        <div className="perm-head">
          <div className="seg" role="tablist" aria-label="Chế độ xem phân quyền">
            <button type="button" role="tab" aria-selected={tab === "matrix"} className={tab === "matrix" ? "on" : ""} onClick={() => void showMatrix()}>Ma trận</button>
            <button type="button" role="tab" aria-selected={tab === "edit"} className={tab === "edit" ? "on" : ""} onClick={() => setTab("edit")}>Chỉnh role</button>
          </div>
        </div>
        <p className="sub">
          Mỗi role người lớn có một bộ quyền mặc định. Quản trị viên có thể tắt bớt rồi bật lại các quyền đó, nhưng chưa cấp
          được quyền ngoài mặc định. Quyền bị tắt có hiệu lực ngay (tối đa 60 giây).
        </p>
      </div>
      {loading && catalog.length === 0 && <p className="sub" role="status">Đang tải phân quyền…</p>}
      {catalog.length === 0 ? null : tab === "matrix" ? (
        <PermissionMatrixView catalog={catalog} roles={roles} byRole={byRole} onOpenRole={openRole} />
      ) : (
        <RolePermissionEditor catalog={catalog} roles={roles} roleCode={roleCode} data={byRole[roleCode]}
          onRoleChange={setRoleCode} onSaved={saved} onDirtyChange={onDirtyChange} />
      )}
    </Page>
  );
}
