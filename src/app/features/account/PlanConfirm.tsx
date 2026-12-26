import { BookOpen, CalendarDays, Map as MapIcon, PenLine, Plus, Send, TriangleAlert, WandSparkles, Zap, type LucideIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import Dialog from '@/app/components/Dialog';
import Lotus from '@/app/components/brand/Lotus';
import { keepFocus } from '@/app/lib/keepFocus';
import type { SubscriptionPlanDto } from '@/app/types/backendContracts';
import { lookOf } from './ParentPlans';
import PlanArt from './PlanArt';
import { creatorAddOnKind, creatorFeatures, creatorLook, isCreatorPlan } from './creatorPlanText';
import { addOnKind, addOnParts } from './addOnText';
import type { PlanAction } from './planAction';

const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

type Perk = { icon: LucideIcon; text: string; note?: string };

const PERK_ICONS: Record<string, LucideIcon> = { ai: WandSparkles, submit: Send };

/** Con số chính xác của gói, nêu trước khi trả tiền; chỉ ghi phần Backend xác nhận gói có. */
function perks(plan: SubscriptionPlanDto): Perk[] {
  if (plan.planType === 'AddOn') return addOnParts(plan).map((text) => ({ icon: Plus, text: `Thêm ${text}` }));
  if (isCreatorPlan(plan)) return creatorFeatures(plan).filter(({ none }) => !none)
    .map(({ key, count, text }) => ({ icon: PERK_ICONS[key] ?? CalendarDays, text: count ? `${count} ${text}` : text }));
  const { benefits, aiCredits } = plan;
  if (!benefits) return [];
  const limit = benefits.weeklyNewLibraryStories;
  return [
    limit === null ? { icon: BookOpen, text: 'Đọc không giới hạn' }
      : { icon: BookOpen, text: `${limit} lần đọc mỗi tháng cho cả nhà`, note: 'Mỗi lần bắt đầu đọc một truyện tính 1 lần' },
    ...(aiCredits > 0 ? [{ icon: WandSparkles, text: `${aiCredits} truyện AI mỗi tháng`, note: 'Lượt chưa dùng không chuyển sang tháng sau' }] : []),
    ...(benefits.writingAssistPerDay > 0 ? [{ icon: PenLine, text: `${benefits.writingAssistPerDay} lượt trợ lý viết mỗi ngày` }] : []),
    ...(benefits.canCopyRoadmapTemplates ? [{ icon: MapIcon, text: 'Lộ trình đọc mẫu cho bé' }] : []),
  ];
}

/** Đầm sen phía sau hình của gói. Chỉ để trang trí. */
const Pond = () => <svg className="pc-pond" viewBox="0 0 240 200" preserveAspectRatio="none" aria-hidden="true">
  <path d="M0 40Q60 18 120 34T240 26V200H0Z" className="far" />
  <path d="M0 92Q70 70 140 88T240 80V200H0Z" className="near" />
</svg>;

/** Trăng, lau sậy và lá sen; chỉ hiện khi hình đứng (màn rộng). */
const Decor = () => <svg className="pc-decor" viewBox="0 0 236 600" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <circle cx="118" cy="262" r="104" className="moon" />
  <path d="M26 470Q22 380 34 286M46 474Q50 400 42 338M212 462Q218 390 206 322" className="stem" />
  <path d="M34 286V250M42 338V310M206 322V290" className="cattail" />
  <ellipse cx="66" cy="548" rx="40" ry="9" className="pad" />
  <ellipse cx="196" cy="500" rx="26" ry="6" className="pad" />
</svg>;

type Props = {
  /** Gói đã nhân số lượng (xem `withQuantity`). */
  plan: SubscriptionPlanDto;
  /** Giảm giá khi mua nhiều. */
  discount?: { percent: number; saved: number };
  action: PlanAction;
  /** Gói bổ sung lượt AI mua được ngay, gợi ý khi đã hết lượt. */
  aiAddOn?: SubscriptionPlanDto;
  /** Quyền lợi bị giảm so với gói đang dùng. */
  warnings: string[];
  onClose: () => void;
  /** Xem hộp xác nhận của gói khác; chưa tạo giao dịch. */
  onSwitch: (plan: SubscriptionPlanDto) => void;
  onPay: () => void;
};

/** Hộp xác nhận trước khi phụ huynh hoặc Creator trả tiền cho một gói: hình của gói, ngày bắt đầu, quyền lợi, cảnh báo. */
export default function PlanConfirm({ plan, discount, action, aiAddOn, warnings, onClose, onSwitch, onPay }: Props) {
  const payRef = useRef<HTMLButtonElement>(null);
  // Không dùng autoFocus: trên điện thoại hộp dài, trình duyệt sẽ cuộn xuống đáy và che tên gói.
  useEffect(() => {
    const box = payRef.current?.closest<HTMLElement>('[role="dialog"]');
    return box && payRef.current ? keepFocus(box, payRef.current) : undefined;
  }, []);
  const addOn = plan.planType === 'AddOn';
  const main = isCreatorPlan(plan) ? creatorLook(plan).kind : lookOf(plan).kind;
  const look = addOn ? 'addon' : main;
  const extra = plan.audience === 'Creator' ? creatorAddOnKind(plan) : addOnKind(plan);
  const { label, when, aiWait } = action;
  const WhenIcon = when?.now ? Zap : CalendarDays;

  return <Dialog title={`${label} ${plan.name}`} onClose={onClose} className={`pc-dlg ${look}`} bare>
    <div className="pc-scene" aria-hidden="true">
      <Pond />
      <Decor />
      <div className="pc-lotus"><Lotus size={58} /></div>
      <div className="pc-art"><PlanArt kind={addOn ? `add-${extra}` : main} /></div>
    </div>
    <div className="pc-body">
      <div className="pc-head">
        <span>{label}</span>
        <b className="display">{plan.name}</b>
        <p><b className="display">{money(plan.priceVnd)}</b>{!addOn && (plan.planType === 'CreatorPack' ? ' / lần mua' : ' / tháng')}</p>
        {discount && <p className="pc-saved">Đã giảm {discount.percent}%, tiết kiệm {money(discount.saved)}</p>}
      </div>
      {when && <div className="pc-when"><WhenIcon className="ic" aria-hidden /><div><b>{when.title}</b>{when.note && <small>{when.note}</small>}</div></div>}
      <ul className="pc-perks">
        {perks(plan).map(({ icon: Icon, text, note }) => <li key={text}><Icon aria-hidden /><div>{text}{note && <small>{note}</small>}</div></li>)}
      </ul>
      {warnings.map((text) => <p key={text} className="pc-warn"><TriangleAlert className="ic" aria-hidden />{text}</p>)}
      {aiWait && <div className="pc-ai">
        <b className="display">Bạn đã hết lượt tạo truyện AI</b>
        <p>{aiWait}</p>
        {aiAddOn && <button type="button" className="btn btn-gold btn-c" onClick={() => onSwitch(aiAddOn)}>Thêm {aiAddOn.aiCredits} lượt dùng ngay · {money(aiAddOn.priceVnd)}</button>}
      </div>}
    </div>
    <div className="pc-actions">
      <button type="button" className="btn btn-g" onClick={onClose}>Để sau</button>
      <button ref={payRef} type="button" className="btn btn-p btn-c" onClick={onPay}>{label} · {money(plan.priceVnd)}</button>
    </div>
  </Dialog>;
}
