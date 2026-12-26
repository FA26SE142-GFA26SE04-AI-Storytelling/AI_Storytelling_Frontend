"use client";

import { useEffect, type FormEvent } from "react";
import { fmt } from "@/app/features/staff/ui";
import type { PlanSettingGroup, PlanTabStatus } from "./planSettingGroups";
import { usePlanSettingsDraft } from "./usePlanSettingsDraft";
import "@/app/styles/features/staff/plan-settings/plan-dialogs.css";

/** Trạng thái form báo lên trang, để đánh dấu nhóm, hỏi khi bỏ thay đổi và khóa đổi nhóm lúc đang lưu. */
export type PanelState = { groupId: string | null; status: PlanTabStatus; dirty: boolean; saving: boolean };
export const IDLE_PANEL: PanelState = { groupId: null, status: null, dirty: false, saving: false };

/** Form của một nhóm cài đặt chung. Đổi nhóm hoặc tải lại thì trang đổi `key`, nên nháp không lẫn giữa các nhóm. */
export default function PlanSettingsPanel({ group, hidden, onState }: {
  group: PlanSettingGroup;
  /** Ẩn khi đang tìm kiếm nhưng vẫn giữ số đang sửa. */
  hidden?: boolean;
  onState: (state: PanelState) => void;
}) {
  const keys = group.fields.map((f) => f.key);
  const s = usePlanSettingsDraft({ fields: keys, savedMessage: `Đã lưu ${group.label}.` });
  const status = s.statusOf(keys);
  const { isDirty: dirty, saving } = s;

  useEffect(() => { onState({ groupId: group.id, status, dirty, saving }); }, [onState, group.id, status, dirty, saving]);
  useEffect(() => () => onState(IDLE_PANEL), [onState]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await s.save();
  };

  return (
    <section className="sys-panel" hidden={hidden}>
      <h3 className="display">{group.label}</h3>
      <p className="ps-hint">{group.hint}</p>
      {s.draft ? (
        <form className="sys-panel-form" onSubmit={handleSubmit}>
          {group.render(s.draft, s.updateField)}
          <div className="ps-footer">
            <span className="ps-updated-at">
              Cập nhật lần cuối (gói, tác giả và AI): {s.updatedAt ? fmt(s.updatedAt) : "Chưa cập nhật"}
            </span>
            {dirty && s.isValid && (
              <div className="ps-actions">
                <button type="submit" className="btn btn-p" disabled={saving}>{saving ? "Đang lưu..." : "Lưu thay đổi"}</button>
              </div>
            )}
          </div>
        </form>
      ) : s.error ? (
        <div className="sys-panel-form">
          <p className="notice err" role="alert" data-inline-notice>{s.error}</p>
          <div className="row"><button type="button" className="btn btn-s" onClick={s.reload}>Thử lại</button></div>
        </div>
      ) : (
        <div className="ps-loading"><span>Đang tải cài đặt...</span></div>
      )}
    </section>
  );
}
