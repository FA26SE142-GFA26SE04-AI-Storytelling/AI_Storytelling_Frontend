import { Fragment, useEffect, useRef } from "react";
import type { LucideIcon } from "lucide-react";
import { STATUS_MARK, type PlanTabStatus } from "./plan-settings/planSettingGroups";

export type NavGroup = { id: string; label: string; icon: LucideIcon; count: number; mark?: PlanTabStatus };
export type NavSection = { label: string; groups: NavGroup[] };

/**
 * Nhóm cần mở theo `?group=`. `operational` null: danh sách nhóm vận hành đang tải.
 * Trả null khi còn phải chờ danh sách đó, hoặc không có nhóm nào.
 */
export function resolveGroup(wanted: string | null, operational: string[] | null, plan: string[]): string | null {
  if (wanted && (plan.includes(wanted) || operational?.includes(wanted))) return wanted;
  if (operational === null) return null;
  return [...operational, ...plan][0] ?? null;
}

/** Cột trái của trang Cấu hình hệ thống; phần không có nhóm nào thì không hiện tiêu đề. */
export function SystemSettingsNav({ sections, active, disabled, onPick }: {
  sections: NavSection[];
  active: string | null;
  disabled?: boolean;
  onPick: (id: string) => void;
}) {
  const nav = useRef<HTMLElement>(null);
  const total = sections.reduce((sum, s) => sum + s.groups.length, 0);
  // Màn hẹp: các nhóm nằm một hàng cuộn ngang, nên đưa nhóm đang mở vào tầm nhìn; làm lại khi có thêm nhóm tải xong.
  useEffect(() => {
    nav.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [active, total]);
  return (
    <nav ref={nav} className="sys-nav" aria-label="Nhóm cấu hình">
      {sections.filter((s) => s.groups.length > 0).map((section) => (
        <Fragment key={section.label}>
          <h3 className="sys-nav-title">{section.label}</h3>
          {section.groups.map(({ id, label, icon: Icon, count, mark }) => (
            <button key={id} type="button" aria-pressed={id === active} className={id === active ? "on" : ""} disabled={disabled} onClick={() => onPick(id)}>
              <Icon className="ic" aria-hidden="true" />
              <span>{label}</span>
              {mark && <span className={`ps-tab-dot ${mark}`} role="img" aria-label={STATUS_MARK[mark]} title={STATUS_MARK[mark]} />}
              <small>{count}</small>
            </button>
          ))}
        </Fragment>
      ))}
    </nav>
  );
}
