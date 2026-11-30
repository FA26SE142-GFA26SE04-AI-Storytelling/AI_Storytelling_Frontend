"use client";

import { birthYearOptions } from "@/app/lib/guardian";

/** Tháng/năm sinh của bé (không bắt buộc, không hỏi ngày). */
export default function BirthMonthYearField({ month, year, onChange, disabled }: {
  month: number | null;
  year: number | null;
  onChange: (month: number | null, year: number | null) => void;
  disabled?: boolean;
}) {
  const num = (v: string) => (v === "" ? null : Number(v));
  return (
    <div className="field">
      <span className="lbl">Tháng và năm sinh (không bắt buộc)</span>
      <div className="row" style={{ gap: 8 }}>
        <select className="inp" aria-label="Tháng sinh" value={month ?? ""} disabled={disabled} onChange={(e) => onChange(num(e.target.value), year)}>
          <option value="">Tháng</option>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => <option key={m} value={m}>Tháng {m}</option>)}
        </select>
        <select className="inp" aria-label="Năm sinh" value={year ?? ""} disabled={disabled} onChange={(e) => { const y = num(e.target.value); onChange(y === null ? null : month, y); }}>
          <option value="">Năm</option>
          {birthYearOptions().map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>
      <small className="sub">Giúp Taletale tự cập nhật tuổi và gợi ý lộ trình đọc hợp lứa tuổi. Không hỏi ngày sinh.</small>
    </div>
  );
}
