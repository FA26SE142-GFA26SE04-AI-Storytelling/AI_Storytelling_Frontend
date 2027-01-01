import type { MyQuotaDto } from "@/app/types/backendContracts";
import { fmtDay } from "./ui";

/**
 * Các nguồn lượt AI, cộng lại đúng bằng tổng. "Lượt khác" lấy phần còn lại của tổng nên gồm cả lượt thưởng sự kiện mà API
 * chỉ tính vào tổng; không ghi "không hết hạn" vì lượt hoàn lại có hạn dùng.
 */
export function creditSources(q: MyQuotaDto): { label: string; hint: string; count: number }[] {
  return [
    { label: "Gói tháng", hint: q.plan && q.cycleCredits > 0 ? `Hết hạn cùng gói ngày ${fmtDay(q.plan.endAt)}` : "Lượt đi kèm gói đang dùng", count: q.cycleCredits },
    { label: "Gói bổ sung", hint: q.addOnCreditsExpiresAt ? `Hạn sớm nhất ngày ${fmtDay(q.addOnCreditsExpiresAt)}` : "Lượt phụ huynh mua thêm", count: q.addOnCredits },
    { label: "Dùng thử", hint: "Tặng một lần, không hết hạn", count: q.trialCredits },
    { label: "Lượt khác", hint: "Quản trị viên cấp, thưởng sự kiện, hoàn lại hoặc từ gói cũ", count: q.totalRemaining - q.cycleCredits - q.addOnCredits - q.trialCredits },
  ];
}

/** Tổng lượt AI, gói đang dùng và số lượt theo từng nguồn: dùng chung cho trang lượt và chi tiết phụ huynh. */
export default function QuotaSummary({ q }: { q: MyQuotaDto }) {
  return (
    <div className="quota-sum">
      <div className="quota-total">
        <div><small>Tổng lượt AI còn lại</small><strong>{q.totalRemaining} lượt</strong></div>
        <div><small>Gói hiện tại</small><b>{q.plan ? q.plan.planName : "Miễn phí"}</b>{q.plan && <small>Đến {fmtDay(q.plan.endAt)}</small>}</div>
      </div>
      <h3>Lượt đến từ đâu</h3>
      <ul>
        {creditSources(q).map(({ label, hint, count }) => (
          <li key={label} className={count > 0 ? undefined : "none"}>
            <span><b>{label}</b><small>{hint}</small></span>
            <b className="n">{count} lượt</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
