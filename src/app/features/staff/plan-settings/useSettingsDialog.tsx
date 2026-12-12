"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import Dialog from "@/app/components/Dialog";
import { fmt } from "@/app/features/staff/ui";
import PlanSettingsTabs, { planPanelId, planTabId, type SettingsTab } from "./PlanSettingsTabs";
import { usePlanSettingsDraft } from "./usePlanSettingsDraft";
import "@/app/styles/features/staff/plan-settings/plan-dialogs.css";

/**
 * Khung hộp cài đặt dùng chung: tải cấu hình, các tab được giao, đánh dấu tab, nút Lưu.
 * Là hook trả về JSX (không phải component) để `<Dialog><form>` nằm ngay trong cây của hộp gọi nó.
 */
export function useSettingsDialog({ open, onClose, title, tabs, savedMessage }: {
  open: boolean;
  onClose: () => void;
  title: string;
  tabs: readonly SettingsTab[];
  savedMessage: string;
}): ReactNode {
  const fields = tabs.flatMap((t) => t.keys);
  const s = usePlanSettingsDraft({ open, onClose, fields, savedMessage });
  const [tab, setTab] = useState(tabs[0]?.id ?? "");

  useEffect(() => {
    if (!open) setTab(tabs[0]?.id ?? "");
  }, [open, tabs]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await s.save();
  };

  return (
    <Dialog title={title} onClose={onClose} wide>
      {s.loading || !s.draft ? (
        <div className="cp-dialog-body">
          <div className="ps-loading">
            <span>Đang tải cài đặt...</span>
          </div>
          <div className="ps-footer">
            <div className="ps-actions">
              <button type="button" className="btn btn-g" onClick={onClose}>
                Đóng
              </button>
            </div>
          </div>
        </div>
      ) : (
        <form className="cp-dialog-body" onSubmit={handleSubmit}>
          {tabs.length > 1 && (
            <PlanSettingsTabs
              tabs={tabs}
              active={tab}
              status={Object.fromEntries(tabs.map((t) => [t.id, s.statusOf(t.keys)]))}
              onSelect={setTab}
            />
          )}
          {tabs.map((t) => (
            <div
              key={t.id}
              role="tabpanel"
              id={planPanelId(t.id)}
              aria-labelledby={tabs.length > 1 ? planTabId(t.id) : undefined}
              aria-label={tabs.length > 1 ? undefined : title}
              hidden={tab !== t.id}
              className="ps-panel"
            >
              <p className="ps-hint">{t.hint}</p>
              {t.render(s.draft!, s.updateField)}
            </div>
          ))}

          <div className="ps-footer">
            <span className="ps-updated-at">
              Cập nhật lần cuối: {s.updatedAt ? fmt(s.updatedAt) : "Chưa cập nhật"}
            </span>
            <div className="ps-actions">
              <button type="button" className="btn btn-g" onClick={onClose} disabled={s.saving}>
                Đóng
              </button>
              {s.isDirty && s.isValid && (
                <button type="submit" className="btn btn-p" disabled={s.saving}>
                  {s.saving ? "Đang lưu..." : "Lưu thay đổi"}
                </button>
              )}
            </div>
          </div>
        </form>
      )}
    </Dialog>
  );
}
