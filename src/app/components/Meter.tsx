import type { ReactNode } from "react";

type MeterProps = {
  value: number;
  max: number;
  label: string;
  text?: ReactNode;
  thin?: boolean;
  hideText?: boolean;
};

/** Thanh tiến độ dùng chung, hỗ trợ hiển thị mảnh và nhãn tuỳ chọn. */
export default function Meter({
  value,
  max,
  label,
  text,
  thin,
  hideText,
}: MeterProps) {
  const pct = max <= 0 ? 0 : Math.min(100, Math.max(0, (value / max) * 100));

  return (
    <div className={`rm-progress${thin ? " meter-thin" : ""}`}>
      <div
        className="rm-progress-bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-label={label}
      >
        <i style={{ width: `${pct}%` }} />
      </div>
      {!hideText && <b>{text ?? `${value}/${max}`}</b>}
    </div>
  );
}
