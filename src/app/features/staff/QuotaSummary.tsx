import type { MyQuotaDto } from "@/app/types/backendContracts";
import { fmtDay } from "./ui";

/** Gói và lượt của một tài khoản, tách theo nguồn: dùng chung cho trang lượt và chi tiết phụ huynh. */
export default function QuotaSummary({ q }: { q: MyQuotaDto }) {
  return (
    <div className="st-grid">
      <div className="st-kpi"><small>Gói hiện tại</small><b>{q.plan ? `${q.plan.planName}` : "Miễn phí"}</b>{q.plan && <small>Đến {fmtDay(q.plan.endAt)}</small>}</div>
      <div className="st-kpi"><small>Tổng lượt còn lại</small><b>{q.totalRemaining}</b></div>
      <div className="st-kpi"><small>Gói tháng · Gói bổ sung</small><b>{q.cycleCredits} · {q.addOnCredits}</b></div>
      <div className="st-kpi"><small>Dùng thử · Lượt khác</small><b>{q.trialCredits} · {q.otherCredits}</b></div>
    </div>
  );
}
