"use client";
import { confirmDialog } from "@/app/lib/confirm";

import { useCallback, useEffect, useState } from "react";
import { useUrlQuery } from "@/app/lib/urlQuery";
import { BadgeCheck, Eye, Pencil, Plus, RefreshCw, Settings, SlidersHorizontal, Wrench } from "lucide-react";
import Dialog from "@/app/components/Dialog";
import IconButton from "@/app/components/IconButton";
import Pager from "@/app/components/Pager";
import Select from "@/app/components/Select";
import { adminPaymentService as pay } from "@/app/services/paymentService";
import type { AdminPlan } from "@/app/types/adminPlan";
import type { AdminPaymentTransactionDto, CreditAdjustmentDto, MyQuotaDto, PagedResult, ParentAccountDto, PaymentStatus, PlanType, ReconciliationExceptionDto } from "@/app/types/backendContracts";
import { Notice, Page, fmt, useAction } from "./ui";
import CreatePlanDialog from "./CreatePlanDialog";
import ParentPicker, { parentLabel } from "./ParentPicker";
import PlanBenefitChips from "./PlanBenefitChips";
import AddOnBenefitsSection from "./plan-settings/AddOnBenefitsSection";
import QuantityDiscountSection from "./plan-settings/QuantityDiscountSection";
import { planLabel } from "@/app/features/account/addOnPrice";
import PlanSettingsDialog from "./PlanSettingsDialog";
import QuotaAdjustDialog from "./QuotaAdjustDialog";
import QuotaSummary from "./QuotaSummary";
import TransactionDetailDialog from "./TransactionDetailDialog";
import { PayPill } from "./payStatus";
import { AUDIENCE_LABEL, EMPTY_PLAN_FORM, planDraft, toPlanForm, type PlanForm } from "./planBenefits";

export { PayPill };
const money = (n: number) => `${n.toLocaleString("vi-VN")}đ`;
const PLAN_TYPE: Record<PlanType, string> = { Reading: "Gói Đọc", Creative: "Gói Sáng tạo", AddOn: "Gói bổ sung", Legacy: "Gói cũ", CreatorMonthly: "Gói tháng nhà sáng tạo", CreatorPack: "Gói nhà sáng tạo (mua một lần)" };
/** Gói tính tiền theo chu kỳ tháng. */
const isMonthly = (type: PlanType) => type === "Reading" || type === "Creative" || type === "CreatorMonthly";
export const Payer = ({ t }: { t: AdminPaymentTransactionDto }) => <span className="pay-payer"><b>{t.payerName || `Tài khoản #${t.payerUserId}`}</b><small>{t.payerEmail}</small></span>;

/** Luồng 2 UC-L2-08: xem lượt của một tài khoản phụ huynh, cấp / trừ lượt kèm lý do, lịch sử điều chỉnh. */
export function AdminQuota() {
  const [searchText, setSearchText] = useState("");
  const [parent, setParent] = useState<ParentAccountDto | null>(null);
  const userId = parent?.id ?? null;
  const [quota, setQuota] = useState<MyQuotaDto | null>(null);
  const [history, setHistory] = useState<PagedResult<CreditAdjustmentDto> | null>(null);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const load = useCallback(async () => {
    const [h, q] = await Promise.all([pay.adjustments(userId, page), userId ? pay.userQuota(userId) : Promise.resolve(null)]);
    setHistory(h.success ? h.data : null);
    setQuota(q?.success ? q.data : null);
    return q && !q.success ? q.message : null;
  }, [userId, page]);
  const { note, setNote } = useAction(load);
  useEffect(() => { void load().then((err) => { if (err) setNote({ ok: false, text: err }); }); }, [load, setNote]);
  return (
    <Page title="Lượt tạo truyện">
      <Notice note={note} />
      <div className="st-card">
        <div className="st-filters">
          <ParentPicker text={searchText} onText={setSearchText} onPick={(p) => { setParent(p); setSearchText(parentLabel(p)); setPage(1); }} />
          {parent && <button className="btn btn-g" onClick={() => { setParent(null); setSearchText(""); setPage(1); }}>Mọi tài khoản</button>}
          <span className="grow" />
          {parent && quota && <button className="btn btn-p" onClick={() => setOpen(true)}><SlidersHorizontal className="ic" />Điều chỉnh lượt</button>}
        </div>
        {parent && quota && <><h3>{parentLabel(parent)}</h3><QuotaSummary q={quota} /></>}
      </div>
      <div className="st-card st-scroll">
        <h3>Lịch sử điều chỉnh{parent ? ` của ${parentLabel(parent)}` : ""}</h3>
        <table className="st-table stack-table">
          <thead><tr><th>Thời gian</th><th>Tài khoản</th><th>Số lượt</th><th>Lý do</th><th>Người điều chỉnh</th></tr></thead>
          <tbody>
            {history?.items.map((a) => (
              <tr key={a.id}><td data-label="Thời gian">{fmt(a.createdAt)}</td><td data-label="Tài khoản">#{a.userId}</td>
                <td data-label="Số lượt"><span className={`pill ${a.amount > 0 ? "ok" : "flag"}`}>{a.amount > 0 ? `+${a.amount}` : a.amount}</span></td>
                <td data-label="Lý do">{a.reason}</td><td data-label="Người điều chỉnh">{a.adminName}</td></tr>
            ))}
            {history && history.items.length === 0 && <tr><td colSpan={5} className="sub">Chưa có lần điều chỉnh nào.</td></tr>}
          </tbody>
        </table>
        {history && <Pager page={history.pageIndex} totalPages={history.totalPages} hasPrev={history.hasPreviousPage} hasNext={history.hasNextPage} onPage={setPage} />}
      </div>
      {open && parent && <QuotaAdjustDialog userId={parent.id} name={parentLabel(parent)} onClose={() => setOpen(false)} onDone={load} />}
    </Page>
  );
}


const STATUS_FILTER: { value: PaymentStatus | ""; label: string }[] = [
  { value: "", label: "Mọi trạng thái" }, { value: "Pending", label: "Chờ thanh toán" }, { value: "MismatchAmount", label: "Sai số tiền" },
  { value: "Expired", label: "Hết hạn" }, { value: "Paid", label: "Đã thanh toán" },
];

/** Xác nhận giao dịch của gói này làm được gì: gói tháng của phụ huynh và nhà sáng tạo thì áp gói, loại khác chỉ cộng lượt. */
export function planEffect(t: Pick<AdminPaymentTransactionDto, "planType" | "planName">): { confirm: string; done: string; note: string | null } {
  switch (t.planType) {
    case "Legacy":
      return { confirm: `Gói ${t.planName} là gói cũ đã ngừng bán: chỉ cộng lượt tạo truyện AI, không mở gói tháng, cho`, done: "Đã xác nhận thanh toán. Gói cũ chỉ cộng lượt, không mở gói tháng.", note: "Gói cũ, chỉ cộng lượt" };
    case "AddOn":
    case "CreatorPack":
      return { confirm: `Gói ${t.planName} chỉ cộng lượt, không mở gói tháng, cho`, done: "Đã xác nhận thanh toán và cộng lượt.", note: null };
    default:
      return { confirm: `Gói ${t.planName} sẽ được áp cho`, done: "Đã xác nhận thanh toán và áp gói.", note: null };
  }
}

/** Tab Giao dịch: mọi giao dịch, lọc trạng thái, tìm theo mã / email / tên; xác nhận tay giao dịch chưa Paid. */
function TransactionsTab() {
  const [status, setStatus] = useState<PaymentStatus | "">("");
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [list, setList] = useState<PagedResult<AdminPaymentTransactionDto> | null>(null);
  const [detail, setDetail] = useState<AdminPaymentTransactionDto | null>(null);
  // Gõ xong 400 ms mới tìm, tránh gọi API mỗi phím.
  useEffect(() => { const id = setTimeout(() => { setSearch(searchText); setPage(1); }, 400); return () => clearTimeout(id); }, [searchText]);
  const load = useCallback(async () => { const r = await pay.transactions({ pageIndex: page, status, search }); setList(r.success ? r.data : null); return r.success ? null : r.message; }, [page, status, search]);
  const { note, setNote, busy, run } = useAction(load);
  useEffect(() => { void load().then((err) => { if (err) setNote({ ok: false, text: err }); }); }, [load, setNote]);
  const markPaid = async (t: AdminPaymentTransactionDto) => {
    const effect = planEffect(t);
    if (!(await confirmDialog(`Xác nhận đã nhận đủ ${money(t.amount)} cho giao dịch ${t.transactionCode}? ${effect.confirm} ${t.payerEmail || `tài khoản #${t.payerUserId}`}.${t.status === "Pending" && new Date(t.expiresAt).getTime() > Date.now() ? " Giao dịch chưa hết hạn, người dùng vẫn có thể đang chuyển khoản." : ""}`))) return;
    void run(() => pay.markPaid(t.id), effect.done);
  };
  return <>
    <Notice note={note} />
    <div className="st-filters">
      <Select<PaymentStatus | ""> ariaLabel="Lọc trạng thái" value={status} options={STATUS_FILTER} onChange={(v) => { setStatus(v); setPage(1); }} />
      <input className="inp" style={{ width: 280 }} placeholder="Tìm mã giao dịch, email, tên" aria-label="Tìm giao dịch" value={searchText} onChange={(e) => setSearchText(e.target.value)} />
      <IconButton icon={RefreshCw} label="Tải lại" onClick={() => void load()} />
      {list && <span className="sub">{list.totalCount} giao dịch</span>}
    </div>
    <div className="st-card st-scroll">
      <table className="st-table stack-table">
        <thead><tr><th>Mã giao dịch</th><th>Người mua</th><th>Gói</th><th>Số tiền</th><th>Trạng thái</th><th>Tạo lúc</th><th /></tr></thead>
        <tbody>
          {list?.items.map((t) => (
            <tr key={t.id}><td data-label="Mã giao dịch"><code>{t.transactionCode}</code></td><td data-label="Người mua"><Payer t={t} /></td>
              <td data-label="Gói">{planLabel(t)}{planEffect(t).note && <small className="pay-paid">{planEffect(t).note}</small>}</td><td data-label="Số tiền">{money(t.amount)}</td>
              <td data-label="Trạng thái"><PayPill status={t.status} />{t.paidAt && <small className="pay-paid">{fmt(t.paidAt)}</small>}</td><td data-label="Tạo lúc">{fmt(t.createdAt)}</td>
              <td data-label=""><span className="row" style={{ gap: 6 }}>
                <IconButton icon={Eye} label="Chi tiết" onClick={() => setDetail(t)} />
                {t.status !== "Paid" && <button className="btn btn-s" disabled={busy} onClick={() => void markPaid(t)}><BadgeCheck className="ic" />Xác nhận đã trả</button>}</span></td></tr>
          ))}
          {list && list.items.length === 0 && <tr><td colSpan={7} className="sub">Không có giao dịch phù hợp.</td></tr>}
        </tbody>
      </table>
      {list && <Pager page={list.pageIndex} totalPages={list.totalPages} hasPrev={list.hasPreviousPage} hasNext={list.hasNextPage} onPage={setPage} />}
    </div>
    {detail && <TransactionDetailDialog t={detail} onClose={() => setDetail(null)} />}
  </>;
}

/** Lý do không áp được gói: `NotApplied` là chưa áp, còn lại là nội dung lỗi lần áp gần nhất. */
const reasonText = (r: string) => (r === "NotApplied" ? "Chưa được áp gói" : "Áp gói bị lỗi");

/** Tab Chờ áp gói (UC-L2-13): giao dịch đã trả tiền nhưng chưa có chu kỳ / lượt; Admin áp lại, không cộng hai lần. */
function ReconciliationTab() {
  const [status, setStatus] = useState<"Open" | "Resolved">("Open");
  const [page, setPage] = useState(1);
  const [list, setList] = useState<PagedResult<ReconciliationExceptionDto> | null>(null);
  const load = useCallback(async () => { const r = await pay.reconciliation(status, page); setList(r.success ? r.data : null); return r.success ? null : r.message; }, [status, page]);
  const { note, setNote, busy, run } = useAction(load);
  useEffect(() => { void load().then((err) => { if (err) setNote({ ok: false, text: err }); }); }, [load, setNote]);
  return <>
    <Notice note={note} />
    <div className="st-filters">
      <div className="seg" role="radiogroup" aria-label="Trạng thái xử lý" style={{ maxWidth: 260 }}>
        {([["Open", "Cần xử lý"], ["Resolved", "Đã xử lý"]] as const).map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={status === v} className={status === v ? "on" : ""} onClick={() => { setStatus(v); setPage(1); }}>{l}</button>)}
      </div>
      <IconButton icon={RefreshCw} label="Tải lại" onClick={() => void load()} />
    </div>
    <div className="st-card st-scroll">
      <table className="st-table stack-table">
        <thead><tr><th>Mã giao dịch</th><th>Người mua</th><th>Gói</th><th>Số tiền</th><th>Vấn đề</th><th>Ghi nhận lúc</th><th /></tr></thead>
        <tbody>
          {list?.items.map((x) => (
            <tr key={x.id}><td data-label="Mã giao dịch"><code>{x.transaction.transactionCode}</code></td><td data-label="Người mua"><Payer t={x.transaction} /></td>
              <td data-label="Gói">{planLabel(x.transaction)}</td><td data-label="Số tiền">{money(x.transaction.amount)}</td>
              <td data-label="Vấn đề"><span className="pill flag" title={x.reason === "NotApplied" ? undefined : x.reason}>{reasonText(x.reason)}</span></td>
              <td data-label="Ghi nhận lúc">{fmt(x.createdAt)}{x.resolvedAt && <small className="pay-paid">Xử lý {fmt(x.resolvedAt)}{x.resolvedByName ? ` · ${x.resolvedByName}` : ""}</small>}</td>
              <td data-label="">{x.status === "Open" && <button className="btn btn-s" disabled={busy} onClick={async () => {
                if (await confirmDialog(`Áp lại gói ${x.transaction.planName} cho ${x.transaction.payerEmail || `tài khoản #${x.transaction.payerUserId}`}? Gói đã áp rồi thì không cộng thêm.`)) void run(() => pay.resolve(x.id), "Đã áp lại gói.");
              }}><Wrench className="ic" />Áp lại gói</button>}</td></tr>
          ))}
          {list && list.items.length === 0 && <tr><td colSpan={7} className="sub">{status === "Open" ? "Không có giao dịch nào chờ áp gói." : "Chưa có giao dịch nào được xử lý."}</td></tr>}
        </tbody>
      </table>
      {list && <Pager page={list.pageIndex} totalPages={list.totalPages} hasPrev={list.hasPreviousPage} hasNext={list.hasNextPage} onPage={setPage} />}
    </div>
  </>;
}

/** Luồng 2 mục 5.1, 5.3: giao dịch (xác nhận tay) và giao dịch đã trả tiền nhưng chưa áp gói. */
export function AdminPayments() {
  const [query, setQuery] = useUrlQuery();
  const tab: "tx" | "rec" = query.get("tab") === "rec" ? "rec" : "tx";
  const setTab = (t: "tx" | "rec") => setQuery({ tab: t === "tx" ? null : t });
  return (
    <Page title="Thanh toán">
      <div className="seg" role="tablist" aria-label="Thanh toán" style={{ maxWidth: 360 }}>
        <button type="button" role="tab" aria-selected={tab === "tx"} className={tab === "tx" ? "on" : ""} onClick={() => setTab("tx")}>Giao dịch</button>
        <button type="button" role="tab" aria-selected={tab === "rec"} className={tab === "rec" ? "on" : ""} onClick={() => setTab("rec")}>Chờ áp gói</button>
      </div>
      {tab === "tx" ? <TransactionsTab /> : <ReconciliationTab />}
    </Page>
  );
}
/** Ô nhập số lần kèm hộp "Không giới hạn" (null ở Backend). Gọi như hàm thường để giữ JSX nằm trong AdminPlans. */
const limitField = (label: string, text: string, unlimited: boolean, onText: (v: string) => void, onUnlimited: (v: boolean) => void, note?: string) => (
  <div className="field">
    <label className="field">
      <span className="lbl">{label}</span>
      <input className="inp" type="number" min={0} step={1} required={!unlimited} disabled={unlimited} value={unlimited ? "" : text} onChange={(e) => onText(e.target.value)} />
    </label>
    <label className="row" style={{ gap: 8 }}>
      <input type="checkbox" checked={unlimited} onChange={(e) => onUnlimited(e.target.checked)} />
      Không giới hạn
    </label>
    {note && <small>{note}</small>}
  </div>
);

/** Luồng 5 mục 5a: xem quyền lợi, sửa tên, giá, lượt AI, quyền lợi và bật / tắt bán gói. Đổi giá chỉ áp cho giao dịch tạo sau đó. */
export function AdminPlans() {
  const [plans, setPlans] = useState<AdminPlan[] | null>(null);
  const [edit, setEdit] = useState<AdminPlan | null>(null);
  const [creating, setCreating] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [form, setForm] = useState<PlanForm>(EMPTY_PLAN_FORM);
  const load = useCallback(async () => { const r = await pay.plans(); setPlans(r.data ?? []); return r.success ? null : r.message; }, []);
  const { note, setNote, busy, run } = useAction(load);
  useEffect(() => { void load().then((err) => { if (err) setNote({ ok: false, text: err }); }); }, [load, setNote]);
  const open = (p: AdminPlan) => { setEdit(p); setForm(toPlanForm(p)); };
  const draft = edit ? planDraft(edit, form) : null;
  const benefits = draft?.benefits;
  const int = (v: string, min = 0) => Math.max(min, Math.floor(+v || 0));
  const save = async () => {
    if (!edit || !draft || busy || !draft.valid || !draft.changed) return;
    const ok = await run(() => pay.updatePlan(edit.id, draft.request), `Đã lưu ${draft.request.name}.`);
    if (ok) setEdit(null);
  };
  return (
    <Page
      title="Gói dịch vụ"
      actions={<>
        <IconButton icon={Settings} label="Cài đặt gói" className="btn btn-s" onClick={() => setSettingsOpen(true)} />
        <IconButton icon={Plus} label="Tạo gói" className="btn btn-p" onClick={() => setCreating(true)} />
      </>}
    >
      <Notice note={note} />
      <div className="st-card st-scroll">
        <table className="st-table stack-table">
          <thead><tr><th>Tên gói</th><th>Đối tượng</th><th>Loại</th><th>Giá</th><th>Lượt AI</th><th>Quyền lợi</th><th>Trạng thái</th><th /></tr></thead>
          <tbody>
            {plans?.map((p) => (
              <tr key={p.id}><td data-label="Tên gói"><b>{p.name}</b></td><td data-label="Đối tượng">{(p.audience && AUDIENCE_LABEL[p.audience]) || "—"}</td>
                <td data-label="Loại">{PLAN_TYPE[p.planType] ?? p.planType}</td>
                <td data-label="Giá">{money(p.priceVnd)}{isMonthly(p.planType) ? " / tháng" : ""}</td><td data-label="Lượt AI">{p.aiCredits}</td>
                <td data-label="Quyền lợi"><PlanBenefitChips plan={p} /></td>
                <td data-label="Trạng thái"><span className={`pill ${p.isActive ? "ok" : "draft"}`}>{p.isActive ? "Đang bán" : "Ngừng bán"}</span></td>
                <td data-label=""><IconButton icon={Pencil} label={`Sửa ${p.name}`} onClick={() => open(p)} /></td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <CreatePlanDialog open={creating} onClose={() => setCreating(false)} onCreated={() => void load()} />
      <PlanSettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      {edit && <Dialog title={`Sửa ${edit.name}`} onClose={() => setEdit(null)}>
        <div className="st-form">
          <label className="field"><span className="lbl">Tên gói</span><input className="inp" maxLength={150} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label className="field"><span className="lbl">Giá (đồng)</span><input className="inp" type="number" min={1} step={1000} value={form.priceVnd} onChange={(e) => setForm({ ...form, priceVnd: Math.floor(+e.target.value || 0) })} /></label>
          <label className="field"><span className="lbl">{edit.planType === "Creative" || edit.planType === "CreatorMonthly" ? "Lượt AI mỗi chu kỳ" : "Lượt AI"}</span><input className="inp" type="number" min={0} value={form.aiCredits} onChange={(e) => setForm({ ...form, aiCredits: int(e.target.value) })} /></label>
          {draft?.submitEditable && <label className="field"><span className="lbl">Lượt gửi duyệt</span><input className="inp" type="number" min={0} value={form.submitCredits} onChange={(e) => setForm({ ...form, submitCredits: int(e.target.value) })} /></label>}
          {benefits && <>
            {limitField("Lượt đọc thư viện mỗi chu kỳ", form.libraryLimitText, form.libraryUnlimited, (v) => setForm({ ...form, libraryLimitText: v }), (v) => setForm({ ...form, libraryUnlimited: v }),
              "Mỗi lần bắt đầu đọc một truyện tính 1 lượt; đọc tiếp truyện đang dở không tính.")}
            <label className="field"><span className="lbl">Số hồ sơ bé tối đa</span><input className="inp" type="number" min={1} step={1} value={form.maxChildProfiles} onChange={(e) => setForm({ ...form, maxChildProfiles: int(e.target.value, 1) })} /></label>
            <label className="field"><span className="lbl">Trợ lý viết mỗi ngày</span><input className="inp" type="number" min={0} step={1} value={form.writingAssist} onChange={(e) => setForm({ ...form, writingAssist: int(e.target.value) })} /></label>
            {limitField("Đọc to mỗi tháng", form.readAloudText, form.readAloudUnlimited, (v) => setForm({ ...form, readAloudText: v }), (v) => setForm({ ...form, readAloudUnlimited: v }))}
            <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={form.canCopy} onChange={(e) => setForm({ ...form, canCopy: e.target.checked })} style={{ accentColor: "var(--primary)" }} />Cho sao chép lộ trình mẫu</label>
          </>}
          {draft?.addOnEditable && <AddOnBenefitsSection
            value={{ childProfiles: form.addOnChildProfiles, libraryStories: form.addOnLibraryStories, writingAssistPerDay: form.addOnWritingAssist }}
            onChange={(a) => setForm({ ...form, addOnChildProfiles: a.childProfiles, addOnLibraryStories: a.libraryStories, addOnWritingAssist: a.writingAssistPerDay })}
            error={draft.error} />}
          {draft?.quantityEditable && <QuantityDiscountSection priceVnd={form.priceVnd} maxQuantity={form.maxQuantity} discounts={form.discounts}
            onChange={(next) => setForm({ ...form, ...next })} error={draft.quantityProblem} />}
          {draft?.error && !draft.addOnEditable && <p className="notice warn" data-inline-notice>{draft.error}</p>}
          <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={form.isActive} disabled={edit.planType === "Legacy" || (edit.planType === "CreatorPack" && !edit.isActive)} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} style={{ accentColor: "var(--primary)" }} />Đang bán</label>
          {edit.planType === "Legacy" && <p className="notice warn">Gói cũ chỉ còn trong lịch sử giao dịch, không bật bán lại được.</p>}
          {edit.planType === "CreatorPack" && <p className="notice warn">Gói mua một lần đã ngừng bán, chỉ còn trong lịch sử giao dịch.</p>}
          <p className="notice">Thay đổi chỉ áp cho giao dịch tạo sau khi lưu; giao dịch đang chờ giữ giá cũ.</p>
          <div className="row"><button className="btn btn-g" onClick={() => setEdit(null)}>Huỷ</button><span className="grow" />
            {draft?.changed && <button className="btn btn-p" disabled={busy || !draft.valid} onClick={save}>Lưu</button>}</div>
        </div>
      </Dialog>}
    </Page>
  );
}
