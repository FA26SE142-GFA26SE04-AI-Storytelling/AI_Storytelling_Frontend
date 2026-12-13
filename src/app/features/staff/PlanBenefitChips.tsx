import { BookOpen, Copy, Library, PenLine, Send, Users, Volume2, type LucideIcon } from "lucide-react";
import type { AdminPlan } from "@/app/types/adminPlan";
import { planBenefitItems, type BenefitKey } from "./planBenefits";
import "@/app/styles/features/staff/PlanBenefitChips.css";

const ICONS: Record<BenefitKey, LucideIcon> = {
  profiles: Users, library: Library, copy: Copy, assist: PenLine, readAloud: Volume2, submit: Send,
  addOnProfiles: Users, addOnLibrary: Library, addOnAssist: PenLine,
};

/** Quyền lợi của gói dạng chip nhỏ (icon + số); rê chuột hoặc đọc màn hình ra câu đầy đủ. */
export default function PlanBenefitChips({ plan }: { plan: AdminPlan }) {
  const items = planBenefitItems(plan);
  if (!items.length) return <span className="sub">—</span>;
  return <span className="pb-chips">{items.map(({ key, value, title }) => {
    const Icon = ICONS[key] ?? BookOpen;
    return <span key={key} className="pb-chip" title={title} aria-label={title} role="img"><Icon className="ic" aria-hidden="true" />{value}</span>;
  })}</span>;
}
