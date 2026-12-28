"use client";

import { useEffect, useState } from "react";
import Dialog from "@/app/components/Dialog";
import Pager from "@/app/components/Pager";
import Select, { type SelectOption } from "@/app/components/Select";
import { formatVnDate, formatVnDateTime } from "@/app/features/events/eventTime";
import { confirmDialog } from "@/app/lib/confirm";
import { AGE_BANDS, childStatus } from "@/app/lib/guardian";
import { useUrlQuery } from "@/app/lib/urlQuery";
import { adminParentService as svc, type ParentAccountStatus, type ParentPlanFilter } from "@/app/services/adminParentService";
import type { PagedResult, ParentAccountDetailDto, ParentAccountDto, ParentChildProfileDto, ParentCycleDto } from "@/app/types/backendContracts";
import { PayPill } from "./AdminSystem";
import ParentQuotaDialog, { ParentQuotaButton } from "./ParentQuotaDialog";
import { Notice, Page, Pill, ReasonField, useAction } from "./ui";

const TITLE = "Tài khoản phụ huynh";
const LOCK_WARNING = "Phụ huynh và các con sẽ bị đăng xuất và không đăng nhập được cho tới khi mở khóa. Chu kỳ gói vẫn tính tiếp.";
const STATUS_FILTER: SelectOption<ParentAccountStatus | "">[] = [
  { value: "", label: "Tất cả trạng thái" },
  { value: "Registered", label: "Chưa xác thực email" },
  { value: "Active", label: "Đang hoạt động" },
  { value: "Suspended", label: "Đã khóa" },
];
const PLAN_FILTER: SelectOption<ParentPlanFilter | "">[] = [
  { value: "", label: "Tất cả gói" },
  { value: "Free", label: "Miễn phí" },
  { value: "Reading", label: "Gói Đọc" },
  { value: "Creative", label: "Gói Sáng tạo" },
];
const CHILDREN_FILTER: SelectOption<"yes" | "no" | "">[] = [
  { value: "", label: "Tất cả hồ sơ bé" },
  { value: "yes", label: "Có hồ sơ bé" },
  { value: "no", label: "Chưa có hồ sơ bé" },
];
const CYCLE_STATUS: Record<string, string> = {
  Scheduled: "Chờ bắt đầu", Active: "Đang hoạt động", Superseded: "Đã thay thế", Expired: "Hết hạn",
};
const cycleLimitLabel = ({ newLibraryStoriesLimit, libraryLimitRule }: ParentCycleDto) =>
  newLibraryStoriesLimit === null
    ? "Không giới hạn"
    : `${newLibraryStoriesLimit} ${libraryLimitRule === "Reads" || libraryLimitRule === "Opens" ? "lượt đọc" : "truyện mới"}`;
const cycleDates = (cycle: ParentCycleDto) => `${formatVnDate(cycle.startAt)} – ${formatVnDate(cycle.endAt)}`;
const childAge = ({ age, ageBand }: ParentChildProfileDto) =>
  age === null ? AGE_BANDS.find(({ id }) => id === ageBand)?.label ?? "—" : `${age} tuổi`;
const accountStatus = (status: string) => status === "Suspended" ? "suspended" : status;

function CycleTable({ title, cycles }: { title: string; cycles: ParentCycleDto[] }) {
  return <section>
    <h3 className="sec-h">{title}</h3>
    <div className="st-scroll">
      <table className="st-table stack-table">
        <thead><tr><th>Gói</th><th>Chu kỳ</th><th>Trạng thái</th><th>Hạn mức đã chốt</th></tr></thead>
        <tbody>
          {cycles.map((cycle) => <tr key={cycle.subscriptionId}>
            <td data-label="Gói">{cycle.planName ?? "—"}</td>
            <td data-label="Chu kỳ">{cycleDates(cycle)}</td>
            <td data-label="Trạng thái">{CYCLE_STATUS[cycle.status] ?? cycle.status}</td>
            <td data-label="Hạn mức đã chốt">{cycleLimitLabel(cycle)}</td>
          </tr>)}
          {!cycles.length && <tr><td colSpan={4} className="sub">Không có chu kỳ.</td></tr>}
        </tbody>
      </table>
    </div>
  </section>;
}

export function AdminParents() {
  // Bộ lọc trạng thái và hồ sơ bé nằm trên URL để trang Thống kê mở thẳng danh sách cần xem.
  const [query, setQuery] = useUrlQuery();
  const status = STATUS_FILTER.find(({ value }) => value === query.get("status"))?.value ?? "";
  const children = CHILDREN_FILTER.find(({ value }) => value === query.get("children"))?.value ?? "";
  const [plan, setPlan] = useState<ParentPlanFilter | "">("");
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [list, setList] = useState<PagedResult<ParentAccountDto> | null>(null);
  const [listError, setListError] = useState("");
  const [selected, setSelected] = useState<ParentAccountDto | null>(null);
  const [detail, setDetail] = useState<ParentAccountDetailDto | null>(null);
  const [detailError, setDetailError] = useState("");
  const [locking, setLocking] = useState(false);
  const [quotaOpen, setQuotaOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { note, setNote, busy, run } = useAction(() => {
    setDetail(null);
    setDetailError("");
    setReload((current) => current + 1);
  });

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(searchText.trim()); setPage(1); }, 400);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    let active = true;
    void svc.list({ status: status || undefined, plan: plan || undefined, hasChildren: children ? children === "yes" : undefined, search, pageIndex: page, pageSize: 20 }).then((result) => {
      if (!active) return;
      const lastPage = Math.max(1, result.data?.totalPages ?? 1);
      if (result.success && result.data && page > lastPage) {
        setList(null);
        setListError("");
        setPage(lastPage);
        return;
      }
      setList(result.success ? result.data : null);
      setListError(result.success ? "" : result.message);
    });
    return () => { active = false; };
  }, [status, plan, children, search, page, reload]);

  const selectedId = selected?.id;
  useEffect(() => {
    if (selectedId === undefined) return;
    let active = true;
    void svc.get(selectedId).then((result) => {
      if (!active) return;
      setDetail(result.success ? result.data : null);
      setDetailError(result.success && result.data ? "" : result.message || "Không tải được thông tin tài khoản phụ huynh.");
    });
    return () => { active = false; };
  }, [selectedId, reload]);

  const openDetail = (parent: ParentAccountDto) => {
    setDetail(null);
    setDetailError("");
    setNote(null);
    setQuotaOpen(false);
    setSelected(parent);
  };
  const closeLock = () => { if (!busy) setLocking(false); };
  const lock = async () => {
    if (!detail || detail.status !== "Active" || busy || !reason.trim() || reason.length > 500) return;
    if (await run(() => svc.lock(detail.id, reason.trim()), "Đã khóa tài khoản phụ huynh.")) setLocking(false);
  };
  const unlock = async (parent: ParentAccountDetailDto) => {
    if (busy || !(await confirmDialog(`Mở khóa tài khoản ${parent.fullName}?`))) return;
    await run(() => svc.unlock(parent.id), "Đã mở khóa tài khoản phụ huynh.");
  };

  const libraryRule = detail?.libraryStories.rule;
  const libraryReads = libraryRule === "Reads" || libraryRule === "Opens";

  return <Page title={TITLE}>
    <div className="st-filters">
      <input className="inp" style={{ flex: "1 1 200px", maxWidth: 320 }} placeholder="Tìm tên, tên đăng nhập, email"
        aria-label="Tìm phụ huynh" value={searchText} onChange={(event) => setSearchText(event.target.value)} />
      <Select ariaLabel="Lọc trạng thái" value={status} options={STATUS_FILTER} onChange={(value) => { setQuery({ status: value || null }); setPage(1); }} />
      <Select ariaLabel="Lọc gói" value={plan} options={PLAN_FILTER} onChange={(value) => { setPlan(value); setPage(1); }} />
      <Select ariaLabel="Lọc hồ sơ bé" value={children} options={CHILDREN_FILTER} onChange={(value) => { setQuery({ children: value || null }); setPage(1); }} />
    </div>
    {!selected && <Notice note={note} />}
    <Notice note={listError ? { ok: false, text: listError } : null} />
    <div className="st-card st-scroll">
      <table className="st-table stack-table">
        <thead><tr>
          <th>Họ tên / tên đăng nhập</th><th>Email</th><th>Gói hiện tại</th><th>Hết chu kỳ</th>
          <th>Số hồ sơ trẻ</th><th>Trạng thái</th><th>Lần đăng nhập cuối</th>
        </tr></thead>
        <tbody>
          {list?.items.map((parent) => <tr key={parent.id} style={{ cursor: "pointer" }} onClick={(event) => {
            if (event.target instanceof Element && !event.target.closest("button")) openDetail(parent);
          }}>
            <td data-label="Họ tên / tên đăng nhập">
              <button type="button" className="btn btn-g" onClick={() => openDetail(parent)}>{parent.fullName || parent.username}</button>
              {parent.fullName && <div className="sub">{parent.username}</div>}
            </td>
            <td data-label="Email">{parent.email}</td>
            <td data-label="Gói hiện tại">{parent.currentPlanName}</td>
            <td data-label="Hết chu kỳ">{parent.currentCycleEndAt ? formatVnDate(parent.currentCycleEndAt) : "—"}</td>
            <td data-label="Số hồ sơ trẻ">{parent.childProfileCount}</td>
            <td data-label="Trạng thái"><Pill status={accountStatus(parent.status)} /></td>
            <td data-label="Lần đăng nhập cuối">{formatVnDateTime(parent.lastLoginAt)}</td>
          </tr>)}
          {!listError && !list && <tr><td colSpan={7} className="sub">Đang tải tài khoản phụ huynh…</td></tr>}
          {list?.items.length === 0 && <tr><td colSpan={7} className="sub">Không có tài khoản phụ huynh phù hợp.</td></tr>}
        </tbody>
      </table>
      {list && <Pager page={list.pageIndex} totalPages={list.totalPages} hasPrev={list.hasPreviousPage} hasNext={list.hasNextPage} onPage={setPage} />}
    </div>
    {selected && <Dialog title={selected.fullName || selected.username} wide className="st-dlg" onClose={() => { if (!busy) setSelected(null); }}>
      {!locking && <Notice note={note} />}
      {detailError && <Notice note={{ ok: false, text: detailError }} />}
      {!detail && !detailError && <p className="sub" role="status">Đang tải thông tin tài khoản…</p>}
      {detail && <>
        <div>Tên đăng nhập: {detail.username}</div>
        <div>Email: {detail.email}</div>
        <div>Ngày tạo: {formatVnDateTime(detail.createdAt)}</div>
        <div>Lần đăng nhập cuối: {formatVnDateTime(detail.lastLoginAt)}</div>
        <div>Trạng thái: <Pill status={accountStatus(detail.status)} /></div>
        <div>{detail.childProfileCount} hồ sơ, {detail.activeChildProfileCount} đang hoạt động</div>
        {detail.status === "Suspended" && <>
          <div>Lý do khóa: {detail.lockReason ?? "—"}</div>
          <div>Thời điểm khóa: {formatVnDateTime(detail.lockedAt)}</div>
        </>}
        {detail.childProfiles && <section>
          <h3 className="sec-h">Hồ sơ bé</h3>
          <div className="st-scroll">
            <table className="st-table stack-table">
              <thead><tr><th>Bé</th><th>Tuổi</th><th>Trạng thái</th></tr></thead>
              <tbody>
                {detail.childProfiles.map((child, index) => {
                  const { label, tone } = childStatus(child.status);
                  return <tr key={index}>
                    <td data-label="Bé">Bé {index + 1}</td>
                    <td data-label="Tuổi">{childAge(child)}</td>
                    <td data-label="Trạng thái"><span className={`pill ${tone}`}>{label}</span></td>
                  </tr>;
                })}
                {!detail.childProfiles.length && <tr><td colSpan={3} className="sub">Chưa có hồ sơ bé.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>}
        <section>
          <h3 className="sec-h">Chu kỳ hiện tại</h3>
          <div>{detail.currentPlanName}{detail.currentCycle && ` · ${cycleDates(detail.currentCycle)}`}</div>
          {detail.currentCycle && <div>Hạn mức đã chốt: {cycleLimitLabel(detail.currentCycle)}</div>}
          <div>{libraryReads ? "Lượt đọc thư viện" : "Truyện thư viện mới"}: {detail.libraryStories.limit === null
            ? (libraryReads ? "không giới hạn" : "Không giới hạn")
            : `${detail.libraryStories.used}/${detail.libraryStories.limit} ${detail.libraryStories.period === "Cycle" ? "trong chu kỳ" : "trong tuần"} · làm mới ngày ${formatVnDate(detail.libraryStories.resetsAt)}`}</div>
          <div>Lượt AI còn lại: {detail.aiCredits.totalRemaining}</div>
        </section>
        <CycleTable title="Chu kỳ đã trả trước" cycles={detail.upcomingCycles} />
        <CycleTable title="Lịch sử chu kỳ" cycles={detail.cycleHistory} />
        <section>
          <h3 className="sec-h">Giao dịch gần đây</h3>
          <div className="st-scroll">
            <table className="st-table stack-table">
              <thead><tr><th>Gói</th><th>Số tiền</th><th>Trạng thái</th><th>Ngày tạo</th><th>Ngày thanh toán</th></tr></thead>
              <tbody>
                {detail.recentPayments.map((payment) => <tr key={payment.id}>
                  <td data-label="Gói">{payment.planName ?? "—"}</td>
                  <td data-label="Số tiền">{payment.amount.toLocaleString("vi-VN")} ₫</td>
                  <td data-label="Trạng thái"><PayPill status={payment.status} /></td>
                  <td data-label="Ngày tạo">{formatVnDateTime(payment.createdAt)}</td>
                  <td data-label="Ngày thanh toán">{formatVnDateTime(payment.paidAt)}</td>
                </tr>)}
                {!detail.recentPayments.length && <tr><td colSpan={5} className="sub">Không có giao dịch.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
        <div className="row">
          <ParentQuotaButton onClick={() => setQuotaOpen(true)} /><span className="grow" />
          {detail.status === "Active" && !locking && <button type="button" className="btn btn-no" disabled={busy}
            onClick={() => { setNote(null); setReason(""); setLocking(true); }}>Khóa tài khoản</button>}
          {detail.status === "Suspended" && <button type="button" className="btn btn-ok" disabled={busy}
            onClick={() => unlock(detail)}>Mở khóa</button>}
        </div>
      </>}
    </Dialog>}
    {quotaOpen && selected && <ParentQuotaDialog userId={selected.id} name={selected.fullName || selected.username} onClose={() => setQuotaOpen(false)}
      onChanged={() => setReload((current) => current + 1)} />}
    {locking && <Dialog title="Khóa tài khoản" onClose={closeLock} className="st-dlg">
      <p>{LOCK_WARNING}</p>
      <ReasonField label="Lý do khóa" value={reason} onChange={setReason} />
      <Notice note={note} />
      <div className="row">
        <button type="button" className="btn btn-s" disabled={busy} onClick={closeLock}>Hủy</button>
        <button type="button" className="btn btn-no" disabled={busy || detail?.status !== "Active" || !reason.trim() || reason.length > 500}
          onClick={lock}>Khóa tài khoản</button>
      </div>
    </Dialog>}
  </Page>;
}
