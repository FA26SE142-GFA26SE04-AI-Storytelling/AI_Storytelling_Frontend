'use client';
import { confirmDialog } from "@/app/lib/confirm";
import { useCallback, useEffect, useState } from 'react';
import CreatorQuotaPanel from './CreatorQuotaPanel';
import ParentPlans from './ParentPlans';
import PlanConfirm from './PlanConfirm';
import { planLabel, quote, withQuantity } from './addOnPrice';
import { addOnBenefitLines } from './addOnText';
import { action, changeOf, libraryDropNote, profileDropNote, type CurrentPlan } from './planAction';
import { CircleCheck, Clock, Copy, Receipt } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import IconButton from '@/app/components/IconButton';
import Pager from '@/app/components/Pager';
import SafeImage from '@/app/components/SafeImage';
import { showToast } from '@/app/lib/toast';
import { useAccessLookup } from '@/app/features/staff/staffAccess';
import { paymentService } from '@/app/services/paymentService';
import { subscribeNotifications } from '@/app/services/notificationRealtime';
import type { CreatorQuotaDto, MyQuotaDto, PagedResult, PaymentStatus, PaymentTransactionDto, PlanType, SubscriptionPlanDto } from '@/app/types/backendContracts';

const time = (iso: string) => new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

/** Quyền lợi trên thẻ gói của Creator; thẻ của phụ huynh ở ParentPlans. */
const CREATOR_BENEFITS: Partial<Record<PlanType, (p: SubscriptionPlanDto) => string[]>> = {
  AddOn: addOnBenefitLines,
  CreatorMonthly: (p) => [
    ...(p.aiCredits > 0 ? [`${p.aiCredits} lượt tạo truyện AI mỗi tháng`] : []),
    ...((p.submitCredits ?? 0) > 0 ? [`${p.submitCredits} lượt gửi duyệt mỗi tháng`] : []),
    'Lượt chưa dùng hết hạn cùng gói',
  ],
  CreatorPack: (p) => [`+${p.aiCredits} lượt tạo truyện AI`, `+${p.submitCredits ?? 0} lượt gửi duyệt`],
};

const STATUS: Record<PaymentStatus, [string, string]> = {
  Pending: ['wait', 'Chờ thanh toán'], Paid: ['ok', 'Đã thanh toán'], Expired: ['draft', 'Đã hết hạn'], MismatchAmount: ['flag', 'Sai số tiền'],
};

const APPLIED_NOTE = 'Gói đã được áp cho tài khoản của bạn.';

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
function PayDialog({ tx, paidNote, priceChanged, onClose, onPaid }: { tx: PaymentTransactionDto; paidNote: string; /** Số tiền Backend chốt khác giá vừa xem. */ priceChanged: boolean; onClose: () => void; onPaid: () => void }) {
  const [cur, setCur] = useState(tx);
  // Chốt câu ngay lúc mở: quota tải lại về trước hay sau khi báo đã trả tiền đều có thể đã gồm chu kỳ vừa mua, làm ngày tính ra lùi thêm một kỳ.
  const [doneNote] = useState(paidNote);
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
    <Dialog title={planLabel(cur)} onClose={onClose}>
      {cur.status === 'Paid' ? (
        <div className="pay-done" role="status"><CircleCheck aria-hidden /><b className="display">Thanh toán thành công</b><span>{doneNote}</span></div>
      ) : pending && left > 0 ? (
        <div className="pay-box">
          {priceChanged && <p className="notice warn">Giá vừa thay đổi. Số tiền cần trả là {money(cur.amount)}.</p>}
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
  const [priceChanged, setPriceChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Gói gốc và số lượng phụ huynh đang xem hộp xác nhận. */
  const [confirming, setConfirming] = useState<{ plan: SubscriptionPlanDto; quantity: number } | null>(null);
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
  // Chỉ phụ huynh được gợi ý mua lẻ; gói gộp có lượt gửi duyệt không còn bán cho họ (xem ParentPlans).
  const aiAddOn = plans?.filter((plan) => plan.planType === 'AddOn' && plan.aiCredits > 0 && !(audience !== 'creator' && plan.submitCredits) && plan.isPurchasable)
    .sort((a, b) => a.priceVnd - b.priceVnd)[0];
  const actionOf = (plan: SubscriptionPlanDto) => (audience === 'creator' ? action(plan, creatorCurrent, creatorError) : action(plan, quota, !canQuota));

  const txPlan = tx && plans?.find((plan) => plan.id === tx.planId);
  const paidNote = (txPlan && actionOf(txPlan).paid) || APPLIED_NOTE;

  const pay = async (plan: SubscriptionPlanDto, quantity = 1) => {
    if (busy) return;
    setConfirming(null);
    setBusy(true);
    const r = await paymentService.create(plan.id, quantity);
    setBusy(false);
    if (r.success && r.data) { setPriceChanged(r.data.amount !== quote(plan, quantity).total); setTx(r.data); reload(); } else showToast(r.message, 'err');
  };
  const buyAsCreator = async (plan: SubscriptionPlanDto) => {
    if (!busy && await confirmDialog(actionOf(plan).confirm)) await pay(plan);
  };
  const review = (plan: SubscriptionPlanDto, quantity = 1) => setConfirming({ plan, quantity });
  const reviewed = confirming && withQuantity(confirming.plan, confirming.quantity);
  const offer = confirming && quote(confirming.plan, confirming.quantity);

  const benefits = quota?.benefits;
  const libraryUsed = quota?.newLibraryStoriesUsed;
  const libraryLimit = benefits?.weeklyNewLibraryStories;
  const libraryLimitRule = benefits?.libraryLimitRule;
  const libraryExhausted = typeof libraryUsed === 'number'
    && typeof libraryLimit === 'number' && libraryUsed >= libraryLimit;
  const upgradePlan = quota?.plan
    ? plans?.find((plan) => plan.isPurchasable && plan.planType !== 'AddOn' && changeOf(plan, quota.plan) === 'Upgrade')
    : undefined;
  const exhaustedHint = !libraryExhausted ? '' : [
    libraryLimitRule === 'Opens'
      ? 'Đã dùng hết lượt đọc thư viện. Mỗi lần bắt đầu đọc một truyện tính 1 lượt; đọc tiếp truyện đang dở không tính.'
      : libraryLimitRule === 'Reads'
        ? 'Đã dùng hết lượt đọc thư viện. Đọc lại truyện cũ cũng tính lượt.'
        : 'Đã hết lượt mở truyện mới. Bạn vẫn đọc lại được truyện đã mở.',
    upgradePlan && `Bạn có thể chọn Nâng cấp ở ${upgradePlan.name} bên dưới.`,
  ].filter(Boolean).join(' ');
  const headStyle = audience === 'creator'
    ? { margin: 0, textAlign: 'left' as const, fontSize: 'var(--fs-2xl)' }
    : { margin: 0, textAlign: 'center' as const };

  return <section className="sec plan-page" style={{ gap: 24 }}>
    <h3 className="display" style={headStyle}>{audience === 'creator' ? 'Gói và lượt' : 'Nâng cấp gói'}</h3>

    {audience === 'creator' && <CreatorQuotaPanel quota={creatorQuota} error={creatorError} plans={plans ?? []} plansLoading={plans === null}
      benefitsOf={(p) => CREATOR_BENEFITS[p.planType]?.(p) ?? []} buyLabelOf={(p) => actionOf(p).label} busy={busy} onBuy={(p) => void buyAsCreator(p)} />}

    {audience === 'parent' && <ParentPlans quota={quota} showQuota={canQuota} plans={plans} hint={exhaustedHint} busy={busy}
      isCurrent={(p) => !!quota?.plan && changeOf(p, quota.plan) === 'Renew'} labelOf={(p) => actionOf(p).label} onBuy={review} />}

    <div className="pay-history">
      <h4 className="display"><Receipt className="ic" aria-hidden />Lịch sử giao dịch</h4>
      {history === null ? <p className="sub">Đang tải…</p> : history.items.length === 0 ? <p className="empty-line">Bạn chưa có giao dịch nào.</p> : (
        <table className="st-table stack-table">
          <thead><tr><th>Gói</th><th>Số tiền</th><th>Mã giao dịch</th><th>Tạo lúc</th><th>Trạng thái</th><th /></tr></thead>
          <tbody>{history.items.map((t) => {
            const [tone, label] = STATUS[t.status] ?? ['draft', t.status];
            return <tr key={t.id}>
              <td data-label="Gói">{planLabel(t)}{t.planType === 'Legacy' && <small className="pay-paid">Gói cũ, chỉ cộng lượt</small>}</td>
              <td data-label="Số tiền">{money(t.amount)}</td>
              <td data-label="Mã giao dịch"><code>{t.transactionCode}</code></td>
              <td data-label="Tạo lúc">{time(t.createdAt)}</td>
              <td data-label="Trạng thái"><span className={`pill ${tone}`}>{label}</span>{t.status === 'Paid' && t.paidAt && <small className="pay-paid">{time(t.paidAt)}</small>}{t.status === 'MismatchAmount' && <small className="pay-paid">Đang chờ quản trị viên xử lý</small>}</td>
              <td data-label="">{t.status === 'Pending' && t.qrCodeUrl && <button className="btn btn-s" onClick={() => { setPriceChanged(false); setTx(t); }}>Tiếp tục thanh toán</button>}</td>
            </tr>;
          })}</tbody>
        </table>
      )}
      {history && <Pager page={history.pageIndex} totalPages={history.totalPages} hasPrev={history.hasPreviousPage} hasNext={history.hasNextPage} onPage={setPage} />}
    </div>

    {confirming && reviewed && offer && <PlanConfirm key={reviewed.id} plan={reviewed} action={actionOf(reviewed)} aiAddOn={aiAddOn}
      discount={offer.percent > 0 ? { percent: offer.percent, saved: offer.full - offer.total } : undefined}
      warnings={[profileDropNote(reviewed, quota), libraryDropNote(reviewed, quota)].filter(Boolean)}
      onClose={() => setConfirming(null)} onSwitch={(p) => review(p)} onPay={() => void pay(confirming.plan, confirming.quantity)} />}
    {tx && <PayDialog key={tx.id} tx={tx} paidNote={paidNote} priceChanged={priceChanged} onClose={() => { setTx(null); reload(); }} onPaid={reload} />}
  </section>;
}
