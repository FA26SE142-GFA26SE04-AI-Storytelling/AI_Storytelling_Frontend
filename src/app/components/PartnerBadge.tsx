import { Award } from "lucide-react";
import "@/app/styles/components/PartnerBadge.css";

/** Nhãn "Đối tác" cạnh tên tác giả là nhà sáng tạo đối tác (cờ `authorIsPartner` của truyện). */
export default function PartnerBadge() {
  return (
    <span className="partner-badge" title="Nhà sáng tạo đối tác">
      <Award className="ic" aria-hidden="true" />Đối tác
    </span>
  );
}
