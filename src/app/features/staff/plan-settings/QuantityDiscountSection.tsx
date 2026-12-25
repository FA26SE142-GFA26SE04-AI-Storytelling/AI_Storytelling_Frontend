"use client";

import { Plus, ShoppingBasket, Trash2 } from "lucide-react";
import IconButton from "@/app/components/IconButton";
import { quote } from "@/app/features/account/addOnPrice";
import { PLAN_CAPS } from "@/app/features/staff/planBenefits";
import type { QuantityDiscount } from "@/app/types/backendContracts";
import PlanNumberField from "./PlanNumberField";

export interface QuantityDiscountSectionProps {
  priceVnd: number;
  maxQuantity: number;
  discounts: QuantityDiscount[];
  onChange: (next: { maxQuantity: number; discounts: QuantityDiscount[] }) => void;
  /** Lỗi của cả nhóm; null khi hợp lệ. */
  error: string | null;
}

const money = (n: number) => `${n.toLocaleString("vi-VN")} đ`;
const whole = (raw: string) => Math.max(0, Math.floor(Number(raw) || 0));

/** Mua nhiều một lần và bậc giảm giá; chỉ dùng cho Gói bổ sung của phụ huynh bán một loại lượt. */
export default function QuantityDiscountSection({ priceVnd, maxQuantity, discounts, onChange, error }: QuantityDiscountSectionProps) {
  const setTier = (index: number, change: Partial<QuantityDiscount>) =>
    onChange({ maxQuantity, discounts: discounts.map((tier, i) => (i === index ? { ...tier, ...change } : tier)) });
  const last = discounts.at(-1);
  // Bậc mới lớn hơn bậc cuối để không báo lỗi ngay khi vừa thêm.
  const addTier = () => {
    const minQuantity = last ? last.minQuantity + 1 : 2;
    onChange({ maxQuantity: Math.max(maxQuantity, minQuantity), discounts: [...discounts, { minQuantity, discountPercent: last ? last.discountPercent + 1 : 5 }] });
  };

  return (
    <div className="cp-section">
      <div className="cp-section-header">
        <div className="cp-section-title">
          <ShoppingBasket className="ic" style={{ color: "var(--gold-deep)" }} />
          <span>Mua nhiều một lần</span>
        </div>
      </div>
      <small>Mỗi phần là toàn bộ lượt ghi trên gói. Khi có giảm giá, tổng tiền làm tròn xuống nghìn đồng.</small>

      <PlanNumberField label="Số lượng tối đa mỗi lần mua" value={maxQuantity || ""} min={1} max={PLAN_CAPS.maxQuantity} placeholder="1"
        onChange={(raw) => onChange({ maxQuantity: whole(raw), discounts })} />

      {discounts.map((tier, i) => (
        <div key={i} className="cp-tier" role="group" aria-label={`Bậc giảm giá ${i + 1}`}>
          <PlanNumberField label="Mua từ" value={tier.minQuantity || ""} min={2} max={maxQuantity} onChange={(raw) => setTier(i, { minQuantity: whole(raw) })} />
          <PlanNumberField label="Giảm (%)" value={tier.discountPercent || ""} min={1} max={PLAN_CAPS.discountPercent} onChange={(raw) => setTier(i, { discountPercent: whole(raw) })} />
          <IconButton icon={Trash2} label={`Xóa bậc giảm ${i + 1}`} onClick={() => onChange({ maxQuantity, discounts: discounts.filter((_, j) => j !== i) })} />
        </div>
      ))}
      {discounts.length < PLAN_CAPS.discountTiers && (
        <button type="button" className="btn btn-s cp-tier-add" onClick={addTier}><Plus className="ic" aria-hidden />Thêm bậc giảm</button>
      )}

      {error ? <p className="notice warn" data-inline-notice>{error}</p> : priceVnd > 0 && maxQuantity > 1 && (
        <table className="cp-preview">
          <caption>Phụ huynh sẽ trả</caption>
          <thead><tr><th>Số lượng</th><th>Tổng tiền</th><th>Mỗi phần</th></tr></thead>
          <tbody>
            {[...new Set([1, ...discounts.map((tier) => tier.minQuantity), maxQuantity])].map((n) => {
              const { total } = quote({ priceVnd, quantityDiscounts: discounts }, n);
              return <tr key={n}><td>{n}</td><td>{money(total)}</td><td>{money(Math.round(total / n))}</td></tr>;
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
