"use client";

import type { ReactNode } from "react";
import type { DraftState } from "./planSettingsDraft";

export type PlanTabStatus = "invalid" | "dirty" | null;
export type DraftChange = <K extends keyof DraftState>(key: K, value: DraftState[K]) => void;

/** Một tab của hộp cài đặt: các khóa DraftState nó phụ trách và phần giao diện của nó. */
export type SettingsTab = {
  id: string;
  label: string;
  hint: string;
  keys: (keyof DraftState)[];
  render: (draft: DraftState, onChange: DraftChange) => ReactNode;
};

export const planTabId = (id: string) => `ps-tab-${id}`;
export const planPanelId = (id: string) => `ps-panel-${id}`;

const MARK: Record<Exclude<PlanTabStatus, null>, string> = {
  invalid: "có giá trị chưa hợp lệ",
  dirty: "có thay đổi chưa lưu",
};

export default function PlanSettingsTabs({ tabs, active, status, onSelect }: {
  tabs: readonly SettingsTab[];
  active: string;
  status: Record<string, PlanTabStatus>;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="seg ps-tabs" role="tablist" aria-label="Đối tượng áp dụng">
      {tabs.map((t) => {
        const mark = status[t.id];
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={planTabId(t.id)}
            aria-controls={planPanelId(t.id)}
            aria-selected={active === t.id}
            className={active === t.id ? "on" : ""}
            onClick={() => onSelect(t.id)}
          >
            <span>{t.label}</span>
            {mark && <span className={`ps-tab-dot ${mark}`} role="img" aria-label={MARK[mark]} title={MARK[mark]} />}
          </button>
        );
      })}
    </div>
  );
}
