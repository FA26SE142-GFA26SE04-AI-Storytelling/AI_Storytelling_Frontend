"use client";

import type { LucideIcon } from "lucide-react";
import InfoTip from "@/app/components/InfoTip";
import { usePop } from "@/app/lib/motion";
import type { StatMetric } from "@/app/types/adminStatistics";
import StatDetailButton, { type StatDetail } from "./StatDetailButton";
import "@/app/styles/components/stats/StatCard.css";

type StatChange = Pick<StatMetric, "changePercent" | "previous">;

function StatChangeLabel({ changePercent, previous }: StatChange) {
  if (previous === null) return null;
  if (changePercent === null) {
    return previous === 0
      ? <span className="stat-change new" aria-label="Mới so với kỳ trước">mới</span>
      : null;
  }

  const down = changePercent < 0;
  const percent = Math.abs(changePercent).toLocaleString("vi-VN", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  if (changePercent === 0) {
    return <span className="stat-change flat" aria-label="Không đổi so với kỳ trước">{percent} %</span>;
  }
  return (
    <span
      className={`stat-change ${down ? "down" : "up"}`}
      aria-label={`${down ? "Giảm" : "Tăng"} ${percent}% so với kỳ trước`}
    >
      {down ? "▼" : "▲"}{percent} %
    </span>
  );
}

export default function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  info,
  change,
  tone = "default",
  plain = false,
  detail,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  sub?: string;
  info?: string;
  change?: StatChange;
  tone?: "default" | "gold";
  /** Không khung viền: dùng khi nhiều số liệu nằm chung một khung. */
  plain?: boolean;
  /** Có thì cả ô bấm được để mở nơi xem chi tiết. */
  detail?: StatDetail;
}) {
  const valueRef = usePop<HTMLElement>(value);
  const className = `ce-stat stat-card${tone === "gold" ? " stat-card-gold" : ""}${plain ? " stat-plain" : ""}`;

  return (
    <div className={className}>
      <span className="ce-stat-ic">
        <Icon aria-hidden />
      </span>
      <small className="ce-stat-name">
        {label}
        {info ? <InfoTip text={info} /> : null}
      </small>
      <b ref={valueRef} className="stat-value">
        {value}
      </b>
      {change ? <StatChangeLabel {...change} /> : null}
      {sub ? <span className="ce-stat-sub">{sub}</span> : null}
      {detail ? <StatDetailButton label={label} {...detail} /> : null}
    </div>
  );
}
