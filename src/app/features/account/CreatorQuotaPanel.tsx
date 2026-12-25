import '@/app/styles/features/account/CreatorQuotaPanel.css';
import type { CreatorCreditBalanceDto, CreatorQuotaDto, SubscriptionPlanDto } from '@/app/types/backendContracts';
import { useGrowBars, usePop } from '@/app/lib/motion';
import { WandSparkles, Send, Package, Plus, Check, CreditCard, CalendarClock } from 'lucide-react';

const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');

const calcPct = (rem: number, allow: number) =>
  allow > 0 ? Math.min(100, Math.max(0, Math.round((rem / allow) * 100))) : 0;

/** Lượt còn lại theo nguồn; phần bằng 0 hoặc Backend cũ chưa trả thì ẩn. */
const sources = (balance: CreatorCreditBalanceDto): [string, number][] =>
  ([
    ['Trong gói', balance.planRemaining ?? 0],
    ['Mua thêm', balance.addOnRemaining ?? 0],
    ['Đã mua, không hết hạn', balance.purchasedRemaining],
    ['Khác', balance.otherRemaining],
  ] as [string, number][]).filter(([, count]) => count > 0);

export default function CreatorQuotaPanel(props: {
  quota: CreatorQuotaDto | null; // null = đang tải (hiện '…')
  error: boolean; // true = lỗi tải
  plans: SubscriptionPlanDto[]; // gói đang bán cho Creator: gói tháng và gói mua thêm
  plansLoading: boolean;
  benefitsOf: (plan: SubscriptionPlanDto) => string[];
  buyLabelOf: (plan: SubscriptionPlanDto) => string;
  busy: boolean;
  onBuy: (plan: SubscriptionPlanDto) => void;
}) {
  const { quota, error, plans, plansLoading, benefitsOf, buyLabelOf, busy, onBuy } = props;

  const growRef = useGrowBars<HTMLDivElement>('.cqp-bar > i', [quota]);
  const aiNumRef = usePop<HTMLElement>(quota ? quota.aiCredits.totalRemaining : undefined);
  const submitNumRef = usePop<HTMLElement>(quota ? quota.submitCredits.totalRemaining : undefined);

  const balances = [
    { label: 'Lượt tạo truyện AI', Icon: WandSparkles, balance: quota?.aiCredits, numRef: aiNumRef },
    { label: 'Lượt gửi duyệt', Icon: Send, balance: quota?.submitCredits, numRef: submitNumRef },
  ];
  const featuredId = plans.find((plan) => plan.planType !== 'AddOn' && plan.aiCredits > 0)?.id;
  const groups = [
    { title: 'Gói tháng', items: plans.filter((plan) => plan.planType !== 'AddOn') },
    { title: 'Mua thêm', items: plans.filter((plan) => plan.planType === 'AddOn') },
  ].filter((group) => group.items.length > 0);

  return (
    <div className="cqp-layout">
      <div ref={growRef} className="cqp-main">
        <h3 className="cqp-title display">Lượt của bạn</h3>
        {error ? (
          <p className="notice warn">Chưa tải được lượt của bạn. Hãy tải lại trang.</p>
        ) : (
          <>
            <div className="cqp-plan">
              <small>Gói của bạn</small>
              <b className="display">{quota ? quota.plan?.planName ?? 'Miễn phí' : '…'}</b>
              {quota?.plan && <span className="pill ok">Đến {day(quota.plan.endAt)}</span>}
              {quota?.nextPlan && (
                <span className="pill wait">
                  Tiếp theo: {quota.nextPlan.planName} từ {day(quota.nextPlan.startAt)}
                </span>
              )}
            </div>
            <div className="cqp-cards">
              {balances.map(({ label, Icon, balance, numRef }) => (
                <div key={label} className={`cqp-card${balance?.totalRemaining === 0 ? ' cqp-card-empty' : ''}`}>
                  <div className="cqp-head">
                    <span className="cqp-label">
                      <Icon className="ic" aria-hidden />
                      {label}
                    </span>
                    <span ref={numRef} className="cqp-num">
                      {balance ? balance.totalRemaining : '…'}
                    </span>
                  </div>
                  {balance && balance.monthlyAllowance > 0 && (
                    <div className="cqp-bar">
                      <i data-h={`${calcPct(balance.monthlyRemaining, balance.monthlyAllowance)}%`} />
                    </div>
                  )}
                  {balance && (
                    <div className="cqp-pills">
                      <span className="pill">
                        Tháng này: {balance.monthlyRemaining}/{balance.monthlyAllowance}
                      </span>
                      {sources(balance).map(([source, count]) => (
                        <span key={source} className="pill">{source}: {count}</span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {quota && (
              <p className="cqp-refresh">
                <CalendarClock className="ic" aria-hidden />
                Hạn mức tháng làm mới ngày {day(quota.monthlyAllowanceResetsAt)}
              </p>
            )}
          </>
        )}
      </div>

      {plansLoading && <p className="sub">Đang tải gói…</p>}
      {!plansLoading && plans.length === 0 && <p className="notice warn">Hiện chưa có gói nào đang bán.</p>}
      {groups.map((group) => (
        <div key={group.title} className="plan-group">
          <h4 className="display">{group.title}</h4>
          <div className="cqp-packs">
            {group.items.map((plan) => {
              const Icon = plan.planType === 'AddOn' ? Plus : Package;
              const featured = plan.id === featuredId;
              return (
                <article key={plan.id} className={`cqp-pack${featured ? ' featured' : ''}`}>
                  <div className="cqp-pack-head">
                    <Icon className="ic" aria-hidden />
                    <h3 className="cqp-pack-name display">{plan.name}</h3>
                  </div>
                  <p className="cqp-price-row">
                    <b className="cqp-price">{plan.priceVnd.toLocaleString('vi-VN')} ₫</b>{' '}
                    <span className="cqp-unit">{plan.planType === 'CreatorMonthly' ? '/ tháng' : '/ lần mua'}</span>
                  </p>
                  <ul className="cqp-benefits">
                    {benefitsOf(plan).map((benefit) => (
                      <li key={benefit}>
                        <Check className="ic" aria-hidden />
                        {benefit}
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    className={`btn ${featured ? 'btn-p' : 'btn-s'} cqp-buy`}
                    disabled={busy || !plan.isPurchasable}
                    onClick={() => onBuy(plan)}
                  >
                    <CreditCard className="ic" aria-hidden />
                    {buyLabelOf(plan)}
                  </button>
                  {!plan.isPurchasable && plan.lockedReason && (
                    <p className="notice warn">{plan.lockedReason}</p>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
