import type { MyQuotaDto } from "@/app/types/backendContracts";
import { fmtDay } from "./ui";

/** Lượt ngoài gói tháng, gói bổ sung và dùng thử; gồm cả lượt thưởng sự kiện mà API chỉ tính vào tổng, để các nguồn cộng lại đúng bằng tổng. */
export const otherCredits = (q: MyQuotaDto) => q.totalRemaining - q.cycleCredits - q.addOnCredits - q.trialCredits;

/** Gói và lượt của một tài khoản, tách theo nguồn: dùng chung cho trang lượt và chi tiết phụ huynh. */
export default function QuotaSummary({ q }: { q: MyQuotaDto }) {
  return (
    <div className="st-grid">
      <div className="st-kpi"><small>Gói hiện tại</small><b>{q.plan ? `${q.plan.planName}` : "Miễn phí"}</b>{q.plan && <small>Đến {fmtDay(q.plan.endAt)}</small>}</div>
      <div className="st-kpi"><small>Tổng lượt AI còn lại</small><b>{q.totalRemaining}</b></div>
      <div className="st-kpi"><small>Gói tháng · Gói bổ sung</small><b>{q.cycleCredits} · {q.addOnCredits}</b></div>
      <div className="st-kpi"><small>Dùng thử · Lượt khác</small><b>{q.trialCredits} · {otherCredits(q)}</b></div>
    </div>
  );
}
