import { Check } from "lucide-react";
import "@/app/styles/components/PartnerBadge.css";

/** Dấu tích hoa thị vàng ở góc avatar nhà sáng tạo đối tác; đặt bên trong phần tử có class `partner-ring`. */
export default function PartnerSeal() {
  return (
    <span className="partner-seal" aria-hidden="true">
      <span className="partner-seal-in"><Check strokeWidth={3.5} /></span>
    </span>
  );
}
