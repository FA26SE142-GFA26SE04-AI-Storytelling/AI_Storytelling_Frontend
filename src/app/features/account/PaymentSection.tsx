'use client';
import { confirmDialog } from "@/app/lib/confirm";
import { useCallback, useEffect, useState } from 'react';
import CreatorQuotaPanel from './CreatorQuotaPanel';
import { addOnBenefitLines, addOnConfirm } from './addOnText';
import { BookOpen, Check, CircleCheck, Clock, Copy, CreditCard, Package, Plus, Receipt, Sparkles, WandSparkles } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import IconButton from '@/app/components/IconButton';
import Pager from '@/app/components/Pager';
import SafeImage from '@/app/components/SafeImage';
import { showToast } from '@/app/lib/toast';
import { formatVnDate } from '@/app/features/events/eventTime';
import { useAccessLookup } from '@/app/features/staff/staffAccess';
import { paymentService } from '@/app/services/paymentService';
import { subscribeNotifications } from '@/app/services/notificationRealtime';
import type { CreatorQuotaDto, MyQuotaDto, PagedResult, PaymentStatus, PaymentTransactionDto, PlanType, SubscriptionPlanDto } from '@/app/types/backendContracts';

const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');
const time = (iso: string) => new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

const unlimitedLibrary = 'Đọc không giới hạn thư viện công khai';

const roadmapBenefit = 'Dùng lộ trình mẫu cho bé';

function cycleBenefits({ benefits, planType }: SubscriptionPlanDto, fallbackLibrary: string): string[] {
  if (!benefits) return [fallbackLibrary, 'Tối đa 4 hồ sơ bé', ...(planType === 'Reading' ? [roadmapBenefit] : [])];

  const limit = benefits.weeklyNewLibraryStories;
  return [
    limit === null ? unlimitedLibrary : `${limit} lượt đọc thư viện mỗi chu kỳ (mỗi lần bắt đầu đọc một truyện tính 1 lượt)`,
    `Tối đa ${benefits.maxChildProfiles} hồ sơ bé`,
    ...(benefits.canCopyRoadmapTemplates ? [roadmapBenefit] : []),
    ...(benefits.writingAssistPerDay > 0 ? [`${benefits.writingAssistPerDay} lượt trợ lý viết mỗi ngày`] : []),
  ];
}

/** Quyền lợi của từng loại gói theo tài liệu cam kết (F-03). */
const BENEFITS: Record<PlanType, (p: SubscriptionPlanDto) => string[]> = {
  Reading: (p) => [...cycleBenefits(p, unlimitedLibrary), 'Không kèm lượt tạo truyện AI'],
  Creative: (p) => [...cycleBenefits(p, 'Mọi quyền lợi của Gói Đọc'), `${p.aiCredits} lượt tạo truyện AI mỗi chu kỳ`, 'Lượt chưa dùng không chuyển sang tháng sau'],
  AddOn: addOnBenefitLines,
  CreatorMonthly: (p) => [
    ...(p.aiCredits > 0 ? [`${p.aiCredits} lượt tạo truyện AI mỗi tháng`] : []),
    ...((p.submitCredits ?? 0) > 0 ? [`${p.submitCredits} lượt gửi duyệt mỗi tháng`] : []),
    'Lượt chưa dùng hết hạn cùng gói',
  ],
  CreatorPack: (p) => [`+${p.aiCredits} lượt tạo truyện AI`, `+${p.submitCredits ?? 0} lượt gửi duyệt`],
  Legacy: (p) => [`${p.aiCredits} lượt tạo truyện AI`],
};
const PLAN_ICON: Record<PlanType, typeof Sparkles> = { Reading: BookOpen, Creative: WandSparkles, AddOn: Plus, CreatorMonthly: Package, CreatorPack: Package, Legacy: Sparkles };

const STATUS: Record<PaymentStatus, [string, string]> = {
  Pending: ['wait', 'Chờ thanh toán'], Paid: ['ok', 'Đã thanh toán'], Expired: ['draft', 'Đã hết hạn'], MismatchAmount: ['flag', 'Sai số tiền'],
};

/** Hạn mức được chốt lúc mua, nên gói đang bán có thể ít lượt đọc hơn chu kỳ đang dùng: phải báo trước khi trả tiền. */
function libraryDropNote(plan: SubscriptionPlanDto, quota: MyQuotaDto | null): string {
  const next = plan.benefits?.weeklyNewLibraryStories;
  const current = quota?.benefits;
  if (!quota?.plan || typeof next !== 'number' || current?.newLibraryStoriesPeriod !== 'Cycle') return '';

  const limit = current.weeklyNewLibraryStories;
  if (limit !== null) {
    // Cách tính cũ đếm truyện mới chứ không đếm lượt đọc, hai con số không so được với nhau.
    const countsReads = current.libraryLimitRule === 'Reads' || current.libraryLimitRule === 'Opens';
    if (!countsReads || next >= limit - (current.addOnLibraryStories ?? 0)) return '';
  }

  const now = limit === null ? 'không giới hạn' : `${limit - (current.addOnLibraryStories ?? 0)} lượt`;
  return ` Chu kỳ mới có ${next} lượt đọc thư viện, thay vì ${now} như hiện tại.`;
}

/** Gói mới có ít hồ sơ bé hơn gói đang dùng (không tính phần gói mua thêm) thì cũng phải báo trước khi trả tiền. */
function profileDropNote(plan: SubscriptionPlanDto, quota: MyQuotaDto | null): string {
  const next = plan.benefits?.maxChildProfiles;
  const current = quota?.benefits?.maxChildProfiles;
  if (!quota?.plan || typeof next !== 'number' || typeof current !== 'number') return '';
  const base = current - (quota.benefits?.addOnChildProfiles ?? 0);
  return next < base ? ` Gói mới có tối đa ${next} hồ sơ bé, thay vì ${base} như hiện tại.` : '';
}

/** Phần của quota mà câu xác nhận cần; Creator không có `benefits` nên không nhắc lượt đọc thư viện. */
type CurrentPlan = Pick<MyQuotaDto, 'plan' | 'nextPlan' | 'benefits' | 'newLibraryStoriesUsed'>;

/** Mua gói tháng này là gì so với gói đang dùng. Backend cũ chưa trả `changeType` thì suy từ loại gói. */
function changeOf(plan: SubscriptionPlanDto, cur: CurrentPlan['plan'] | undefined): NonNullable<SubscriptionPlanDto['changeType']> {
  if (plan.changeType) return plan.changeType;
  if (!cur) return 'New';
  if (cur.planType === plan.planType) return 'Renew';
  return cur.planType === 'Reading' && plan.planType === 'Creative' ? 'Upgrade' : 'Switch';
}

/** Nút và câu xác nhận của một gói, tuỳ gói đang dùng. */
function action(plan: SubscriptionPlanDto, quota: CurrentPlan | null, quotaHidden = false): { label: string; confirm: string } {
  if (plan.planType === 'CreatorPack') return { label: 'Mua gói', confirm: `Mua ${plan.name} (${money(plan.priceVnd)}): thêm ${plan.aiCredits} lượt tạo truyện AI và ${plan.submitCredits ?? 0} lượt gửi duyệt, không hết hạn.` };
  const cur = quota?.plan;
  const price = money(plan.priceVnd);
  if (plan.planType === 'AddOn') return { label: 'Mua thêm', confirm: addOnConfirm(plan, cur?.endAt ?? null) };
  const change = changeOf(plan, cur);
  // Không xem được gói hiện tại thì không biết là đăng ký mới hay gia hạn: không hứa ngày bắt đầu.
  if (quotaHidden || (!cur && change !== 'New')) return { label: 'Mua gói', confirm: `Mua ${plan.name} (${price}).` };
  if (!cur || change === 'New') return { label: 'Đăng ký', confirm: `Đăng ký ${plan.name} (${price}/tháng). Gói bắt đầu ngay khi thanh toán thành công.` };
  if (change === 'Upgrade') return { label: 'Nâng cấp', confirm: `Nâng lên ${plan.name} (${price}): bắt đầu ngay khi thanh toán xong. Số ngày còn lại của ${cur.planName} không được quy đổi.` };

  const end = day(quota?.nextPlan?.endAt ?? cur.endAt);
  const benefits = quota?.benefits;
  const used = quota?.newLibraryStoriesUsed;
  const limit = benefits?.weeklyNewLibraryStories;
  const hasCycleLimit = limit != null && benefits?.newLibraryStoriesPeriod === 'Cycle';
  const startsImmediately = !quota?.nextPlan && hasCycleLimit && typeof used === 'number' && used >= limit;
  if (change === 'Renew') {
    const earlyStartNote = hasCycleLimit
      ? ' Nếu dùng hết lượt trước ngày đó, chu kỳ mới sẽ bắt đầu ngay để bé đọc tiếp.'
      : '';
    const timing = startsImmediately
      ? 'bạn đã dùng hết lượt đọc thư viện, nên chu kỳ mới bắt đầu ngay khi thanh toán xong.'
      : `chu kỳ mới bắt đầu sau ngày ${end}, lượt hiện tại giữ nguyên.${earlyStartNote}`;
    return { label: 'Gia hạn', confirm: `Gia hạn ${plan.name} (${price}): ${timing}` };
  }
  // Backend mở sớm chu kỳ ngay lúc thanh toán khi gói vừa mua thuộc loại Gói Đọc.
  const timing = startsImmediately && plan.planType === 'Reading'
    ? 'bạn đã dùng hết lượt đọc thư viện, nên gói mới bắt đầu ngay khi thanh toán xong.'
    : `bắt đầu sau khi gói hiện tại hết hạn ngày ${end}.`;
  return { label: 'Chuyển gói', confirm: `Chuyển sang ${plan.name} (${price}): ${timing}` };
}

/** Gói đang bán cho Creator. Gói mua một lần chỉ hiện khi Backend cũ chưa có gói nào khác. */
function creatorPlans(all: SubscriptionPlanDto[]): SubscriptionPlanDto[] {
  const mine = all.filter((p) => p.audience === 'Creator' || p.planType === 'CreatorPack');
  const current = mine.filter((p) => p.planType !== 'CreatorPack');
  return current.length > 0 ? current : mine;
}

/** Thời gian còn lại tới `iso`, dạng mm:ss; hết hạn thì 0. */
function useCountdown(iso: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!iso) return; const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, [iso]);
  const left = iso ? Math.max(0, Math.floor((new Date(iso).getTime() - now) / 1000)) : 0;
  return { left, text: `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}` };
}

/** Popup thanh toán: mã QR, nội dung chuyển khoản, đếm ngược; nghe PaymentConfirmed qua hub để báo ngay, dự phòng hỏi lại mỗi 30 giây tới khi Paid / hết hạn. */
function PayDialog({ tx, onClose, onPaid }: { tx: PaymentTransactionDto; onClose: () => void; onPaid: () => void }) {
  const [cur, setCur] = useState(tx);
  // Mã QR không tải được (thiếu cấu hình tài khoản nhận tiền, mạng lỗi…): ẩn ảnh, báo rõ thay vì hiện hình mặc định.
  const [qrBroken, setQrBroken] = useState(false);
  const pending = cur.status === 'Pending';
  const { left, text } = useCountdown(pending ? cur.expiresAt : null);
  useEffect(() => {
    if (!pending) return;
    let done = false;
    const check = () => void paymentService.myTransactions(1, 20).then((r) => {
      const found = r.data?.items.find((t) => t.id === cur.id);
      if (done || !found || found.status === 'Pending') return;
      done = true;
      setCur(found);
      if (found.status === 'Paid') onPaid();
    });
    // Backend đẩy PaymentConfirmed qua hub nên báo ngay; hỏi thưa 30s để bắt giao dịch hết hạn/thất bại hoặc khi mất kết nối hub.
    const off = subscribeNotifications(check);
    const id = window.setInterval(check, 30_000);
    return () => { done = true; off(); window.clearInterval(id); };
  }, [pending, cur.id, onPaid]);
  const copy = () => void navigator.clipboard?.writeText(cur.transactionCode).then(() => showToast('Đã chép nội dung chuyển khoản.'), () => showToast('Chưa chép được, bạn hãy gõ lại mã.', 'warn'));
  return (
    <Dialog title={cur.planName} onClose={onClose}>
      {cur.status === 'Paid' ? (
        <div className="pay-done" role="status"><CircleCheck aria-hidden /><b className="display">Thanh toán thành công</b><span>Gói đã được áp cho tài khoản của bạn.</span></div>
      ) : pending && left > 0 ? (
        <div className="pay-box">
          {cur.qrCodeUrl && !qrBroken ? <SafeImage className="pay-qr" src={cur.qrCodeUrl} alt={`Mã QR chuyển khoản ${money(cur.amount)}`} onError={() => setQrBroken(true)} />
            : <p className="notice warn pay-qr-missing">Chưa hiện được mã QR. Hãy thử lại sau hoặc liên hệ hỗ trợ.</p>}
          <div className="pay-facts">
            <div><small>Số tiền</small><b>{money(cur.amount)}</b></div>
            <div><small>Nội dung chuyển khoản</small><span className="row" style={{ gap: 6 }}><b><code>{cur.transactionCode}</code></b><IconButton icon={Copy} label="Chép nội dung chuyển khoản" onClick={copy} /></span></div>
            <div><small>Còn lại</small><b className={left < 120 ? 'pay-late' : ''}><Clock className="ic" aria-hidden />{text}</b></div>
          </div>
          <p className="pay-hint">Quét mã bằng app ngân hàng. Trang tự cập nhật khi nhận được tiền.</p>
        </div>
      ) : cur.status === 'MismatchAmount' ? (
        <p className="notice warn">Số tiền chuyển chưa khớp. Quản trị viên đang kiểm tra, bạn không cần chuyển lại.</p>
      ) : (
        <p className="notice warn">Giao dịch đã hết hạn. Nếu bạn đã chuyển tiền, quản trị viên sẽ kiểm tra và xác nhận; nếu chưa, hãy tạo giao dịch mới.</p>
      )}
    </Dialog>
  );
}

/** Trang "Nâng cấp gói" (Luồng 2, F-03, F-05): gói đang dùng và lượt còn lại, các gói đang bán, lịch sử giao dịch. */
export default function PaymentSection({ audience = 'parent' }: { audience?: 'parent' | 'creator' }) {
  const canQuota = useAccessLookup()('quota.parent.view').state !== 'Hidden';
  const [quota, setQuota] = useState<MyQuotaDto | null>(null);
  const [creatorQuota, setCreatorQuota] = useState<CreatorQuotaDto | null>(null);
  const [creatorError, setCreatorError] = useState(false);
  const [plans, setPlans] = useState<SubscriptionPlanDto[] | null>(null);
  const [history, setHistory] = useState<PagedResult<PaymentTransactionDto> | null>(null);
  const [page, setPage] = useState(1);
  const [tx, setTx] = useState<PaymentTransactionDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [rev, setRev] = useState(0);
  const reload = useCallback(() => setRev((n) => n + 1), []);

  useEffect(() => {
    const c = new AbortController(); let alive = true;
    if (audience === 'creator') {
      void Promise.all([paymentService.creatorQuota(c.signal), paymentService.plans(c.signal)]).then(([q, p]) => {
        if (!alive) return;
        setCreatorQuota(q.success ? q.data : null);
        setCreatorError(!q.success);
        if (!q.success) showToast(q.message, 'err');
        setPlans(creatorPlans(p.data ?? []));
        if (!p.success) showToast(p.message, 'err');
      });
    } else {
      void Promise.all([canQuota ? paymentService.myQuota(c.signal) : null, paymentService.plans(c.signal)]).then(([q, p]) => {
        if (!alive) return;
        setQuota(q?.success ? q.data : null);
        setPlans(p.data ?? []);
        if (!p.success) showToast(p.message, 'err');
      });
    }
    return () => { alive = false; c.abort(); };
  }, [rev, audience, canQuota]);
  useEffect(() => {
    const c = new AbortController(); let alive = true;
    void paymentService.myTransactions(page, 10, c.signal).then((r) => { if (alive) setHistory(r.success ? r.data : null); });
    return () => { alive = false; c.abort(); };
  }, [page, rev]);

  const creatorCurrent: CurrentPlan | null = creatorQuota && { plan: creatorQuota.plan ?? null, nextPlan: creatorQuota.nextPlan ?? null };
  const actionOf = (plan: SubscriptionPlanDto) => (audience === 'creator' ? action(plan, creatorCurrent, creatorError) : action(plan, quota, !canQuota));

  const buy = async (plan: SubscriptionPlanDto) => {
    if (busy) return;
    const a = actionOf(plan);
    if (!await confirmDialog(a.confirm + (audience === 'parent' ? profileDropNote(plan, quota) + libraryDropNote(plan, quota) : ''))) return;
    setBusy(true);
    const r = await paymentService.create(plan.id);
    setBusy(false);
    if (r.success && r.data) { setTx(r.data); reload(); } else showToast(r.message, 'err');
  };

  const credits = quota ? [
    [`Kèm ${quota.plan?.planName ?? 'gói tháng'}`, quota.cycleCredits], ['Gói bổ sung', quota.addOnCredits], ['Dùng thử', quota.trialCredits], ['Lượt khác', quota.otherCredits],
  ].filter(([, n]) => (n as number) > 0) as [string, number][] : [];

  const benefits = quota?.benefits;
  const libraryUsed = quota?.newLibraryStoriesUsed;
  const libraryLimit = benefits?.weeklyNewLibraryStories;
  const libraryLimitRule = benefits?.libraryLimitRule;
  const countsLibraryReads = libraryLimitRule === 'Reads' || libraryLimitRule === 'Opens';
  const libraryExhausted = typeof libraryUsed === 'number'
    && typeof libraryLimit === 'number' && libraryUsed >= libraryLimit;
  const upgradePlan = quota?.plan
    ? plans?.find((plan) => plan.isPurchasable && plan.planType !== 'AddOn' && changeOf(plan, quota.plan) === 'Upgrade')
    : undefined;
  const readsAddOn = plans?.find((plan) => plan.planType === 'AddOn' && plan.isPurchasable && (plan.addOnBenefits?.libraryStories ?? 0) > 0);
  const planGroups = [
    { title: 'Gói tháng', items: plans?.filter((plan) => plan.planType !== 'AddOn') ?? [] },
    { title: 'Mua thêm', items: plans?.filter((plan) => plan.planType === 'AddOn') ?? [] },
  ].filter((group) => group.items.length > 0);
  const headStyle = audience === 'creator'
    ? { margin: 0, textAlign: 'left' as const, fontSize: 'var(--fs-2xl)' }
    : { margin: 0, textAlign: 'center' as const };

  return <section className="sec plan-page" style={{ gap: 24 }}>
    <h3 className="display" style={headStyle}>{audience === 'creator' ? 'Gói và lượt' : 'Nâng cấp gói'}</h3>

    {audience === 'parent' && canQuota && (
      <div className="pay-current" aria-label="Gói của bạn">
        <div className="grow">
          <small>Gói của bạn</small>
          <b className="display">{quota === null ? '…' : quota.plan?.planName ?? 'Miễn phí'}</b>
          {quota?.plan && <span className="pill ok">Đến {day(quota.plan.endAt)}</span>}
          {quota?.nextPlan && <span className="pill wait">Tiếp theo: {quota.nextPlan.planName} từ {day(quota.nextPlan.startAt)}</span>}
          {benefits && typeof libraryUsed === 'number' && libraryLimit !== undefined && (
            <p className="sub">
              {countsLibraryReads ? 'Lượt đọc thư viện' : 'Truyện thư viện mới'}: {libraryLimit === null
                ? 'không giới hạn'
                : `${libraryUsed}/${libraryLimit} ${benefits.newLibraryStoriesPeriod === 'Cycle' ? 'trong chu kỳ' : 'trong tuần'} · làm mới ngày ${formatVnDate(benefits.newLibraryStoriesResetsAt)}`}
            </p>
          )}
          {libraryExhausted && (
            <p className="sub">
              {libraryLimitRule === 'Opens'
                ? 'Đã dùng hết lượt đọc thư viện. Mỗi lần bắt đầu đọc một truyện tính 1 lượt; đọc tiếp truyện đang dở không tính.'
                : libraryLimitRule === 'Reads'
                  ? 'Đã dùng hết lượt đọc thư viện. Đọc lại truyện cũ cũng tính lượt.'
                  : 'Đã hết lượt mở truyện mới. Bạn vẫn đọc lại được truyện đã mở.'}
              {readsAddOn && ` Bạn có thể mua ${readsAddOn.name} bên dưới.`}
              {upgradePlan && ` Bạn có thể chọn Nâng cấp ở ${upgradePlan.name} bên dưới.`}
            </p>
          )}
        </div>
        <div className="pay-credits">
          <b>{quota?.totalRemaining ?? '…'}</b>
          <span>lượt tạo truyện AI</span>
          {credits.length > 0 && <div className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>{credits.map(([k, n]) => <span key={k} className="pill">{k}: {n}</span>)}</div>}
        </div>
      </div>
    )}

    {audience === 'creator' && <CreatorQuotaPanel quota={creatorQuota} error={creatorError} plans={plans ?? []} plansLoading={plans === null}
      benefitsOf={(p) => BENEFITS[p.planType]?.(p) ?? []} buyLabelOf={(p) => actionOf(p).label} busy={busy} onBuy={(p) => void buy(p)} />}

    {audience === 'parent' && (<>
      {plans === null && <p className="sub">Đang tải…</p>}
      {planGroups.map((group) => <div key={group.title} className="plan-group">
        <h4 className="display">{group.title}</h4>
        <div className="plan-grid">
          {group.items.map((plan) => {
            const Icon = PLAN_ICON[plan.planType] ?? Sparkles;
            const featured = plan.planType === 'Creative';
            return <article key={plan.id} className={`plan-card${featured ? ' featured' : ''}${plan.isPurchasable ? '' : ' locked'}`}>
              <div className="plan-head">
                <Icon className="plan-icon" aria-hidden />
                <b className="display plan-title">{plan.name}</b>
                <div className="plan-price"><b>{plan.priceVnd.toLocaleString('vi-VN')}</b><span>₫<small>{plan.planType === 'AddOn' ? 'mỗi lần mua' : 'mỗi tháng'}</small></span></div>
                <button className={`btn btn-c ${featured ? 'btn-p' : 'btn-s'}`} disabled={busy || !plan.isPurchasable} onClick={() => void buy(plan)}><CreditCard className="ic" />{actionOf(plan).label}</button>
                {!plan.isPurchasable && plan.lockedReason && <p className="notice warn plan-locked">{plan.lockedReason}</p>}
              </div>
              <ul className="plan-list">{BENEFITS[plan.planType]?.(plan).map((b) => <li key={b}><Check className="ic" />{b}</li>)}</ul>
            </article>;
          })}
        </div>
      </div>)}
      {planGroups.length > 0 && <p className="sub">Chia sẻ truyện lên cộng đồng: tạo tranh và giọng đọc cho bản chia sẻ dùng 1 lượt AI.</p>}
    </>)}

    <div className="pay-history">
      <h4 className="display"><Receipt className="ic" aria-hidden />Lịch sử giao dịch</h4>
      {history === null ? <p className="sub">Đang tải…</p> : history.items.length === 0 ? <p className="empty-line">Bạn chưa có giao dịch nào.</p> : (
        <table className="st-table stack-table">
          <thead><tr><th>Gói</th><th>Số tiền</th><th>Mã giao dịch</th><th>Tạo lúc</th><th>Trạng thái</th><th /></tr></thead>
          <tbody>{history.items.map((t) => {
            const [tone, label] = STATUS[t.status] ?? ['draft', t.status];
            return <tr key={t.id}>
              <td data-label="Gói">{t.planName}{t.planType === 'Legacy' && <small className="pay-paid">Gói cũ, chỉ cộng lượt</small>}</td>
              <td data-label="Số tiền">{money(t.amount)}</td>
              <td data-label="Mã giao dịch"><code>{t.transactionCode}</code></td>
              <td data-label="Tạo lúc">{time(t.createdAt)}</td>
              <td data-label="Trạng thái"><span className={`pill ${tone}`}>{label}</span>{t.status === 'Paid' && t.paidAt && <small className="pay-paid">{time(t.paidAt)}</small>}{t.status === 'MismatchAmount' && <small className="pay-paid">Đang chờ quản trị viên xử lý</small>}</td>
              <td data-label="">{t.status === 'Pending' && t.qrCodeUrl && <button className="btn btn-s" onClick={() => setTx(t)}>Tiếp tục thanh toán</button>}</td>
            </tr>;
          })}</tbody>
        </table>
      )}
      {history && <Pager page={history.pageIndex} totalPages={history.totalPages} hasPrev={history.hasPreviousPage} hasNext={history.hasNextPage} onPage={setPage} />}
    </div>

    {tx && <PayDialog key={tx.id} tx={tx} onClose={() => { setTx(null); reload(); }} onPaid={reload} />}
  </section>;
}
