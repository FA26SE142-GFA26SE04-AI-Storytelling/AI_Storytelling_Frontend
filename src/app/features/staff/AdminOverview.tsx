"use client";

import { useEffect, useState } from "react";
import { Award, ChevronRight, HandCoins, MailWarning, ReceiptText, TriangleAlert, UserRoundCheck, Wallet, type LucideIcon } from "lucide-react";
import { planLabel } from "@/app/features/account/addOnPrice";
import type { AdminPaymentTransactionDto } from "@/app/types/backendContracts";
import { adminPaymentService } from "@/app/services/paymentService";
import StatCard from "@/app/components/stats/StatCard";
import { count, money } from "@/app/components/stats/statFormat";
import { useRiseIn } from "@/app/lib/motion";
import type { CreatorPageProps } from "./CreatorStories";
import { Payer, PayPill } from "./AdminSystem";
import { TODO_PERMISSION, openTodo, useAdminTodo, type AdminTodo } from "./adminTodo";
import { useAccessLookup, useAccessReady } from "./staffAccess";
import { Page, fmt } from "./ui";
import "@/app/styles/features/staff/AdminDashboard.css";

type TodoDef = { key: keyof AdminTodo; label: string; hint?: string; page: string; tone: "wait" | "flag" | "ai" | "ok"; icon: LucideIcon };

/** Mỗi việc đang chờ dẫn thẳng tới trang xử lý việc đó. */
const TODOS: TodoDef[] = [
  { key: "pendingApplications", label: "Đơn đăng ký Creator chờ duyệt", page: "creators", tone: "wait", icon: UserRoundCheck },
  { key: "pendingParentIncome", label: "Đơn nhận thu nhập của phụ huynh chờ duyệt", page: "creators", tone: "wait", icon: HandCoins },
  { key: "mismatchedPayments", label: "Giao dịch sai số tiền", page: "payments", tone: "flag", icon: ReceiptText },
  { key: "openReconciliations", label: "Giao dịch chờ áp gói", hint: "Đã nhận tiền nhưng gói chưa được áp", page: "payments", tone: "flag", icon: TriangleAlert },
  { key: "payoutsDue", label: "Tác giả đến hạn chi trả", page: "creators", tone: "ai", icon: Wallet },
  { key: "pendingInvites", label: "Lời mời nhân viên chưa nhận", page: "staff", tone: "ok", icon: MailWarning },
  { key: "pendingBadges", label: "Huy hiệu chờ duyệt", page: "badges", tone: "wait", icon: Award },
];

/** undefined: đang tải; null: lỗi. */
const show = (v: number | null | undefined, fmt: (n: number) => string = count) => (v === undefined ? "…" : v === null ? "—" : fmt(v));

export default function AdminOverview({ go }: CreatorPageProps) {
  const lookup = useAccessLookup();
  const ready = useAccessReady();
  const can = (code: string) => lookup(code).state !== "Hidden";
  // Thiếu quyền thì ẩn phần đó và không gọi API của nó.
  const canReport = can("report.business.view");
  const canPay = can("payment.manage");
  const todos = TODOS.filter((t) => can(TODO_PERMISSION[t.key]));
  const todo = useAdminTodo(ready, null, can);
  const [recent, setRecent] = useState<AdminPaymentTransactionDto[] | null | undefined>(undefined);

  // Hiệu ứng lướt nhẹ các thẻ khi mở trang
  const animRef = useRiseIn<HTMLDivElement>(".ce-stat, .adm-card", [], { delay: 40, distance: 14 });

  useEffect(() => {
    if (!ready || !canPay) return;
    let alive = true;
    const data = <T,>(p: Promise<{ success: boolean; data: T | null }>) => p.then((r) => (r.success ? r.data : null), () => null);
    void data(adminPaymentService.transactions({ pageIndex: 1, pageSize: 5 })).then((r) => { if (alive) setRecent(r ? r.items : null); });
    return () => { alive = false; };
  }, [ready, canPay]);

  const payIssues = todo === null ? undefined
    : todo.mismatchedPayments === null && todo.openReconciliations === null ? null
    : (todo.mismatchedPayments ?? 0) + (todo.openReconciliations ?? 0);
  const todoTotal = todo === null ? null : todos.reduce((n, t) => n + (todo[t.key] ?? 0), 0);

  return (
    <Page title="Tổng quan">
      <div ref={animRef} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {canReport && (
          <div>
            <button type="button" className="btn btn-s" onClick={() => go("business")}>Xem thống kê</button>
          </div>
        )}
        {canPay && (
          <div className="ce-stats adm-kpis">
            <StatCard
              icon={TriangleAlert}
              label="Giao dịch cần xử lý"
              value={show(payIssues)}
            />
          </div>
        )}

        <section className="adm-card adm-todo" aria-labelledby="adm-todo-h">
          <div className="adm-card-h">
            <h2 id="adm-todo-h" className="display">Việc cần xử lý</h2>
            <span className="adm-card-meta">{todoTotal === null ? "…" : `${count(todoTotal)} việc`}</span>
          </div>
          {todos.length === 0 && <p className="empty-line">Không có việc nào thuộc quyền của bạn.</p>}
          {todos.map(({ key, label, hint, page, tone, icon: Icon }) => {
            const n = todo === null ? undefined : todo[key];
            return (
              <button key={key} type="button" className={`adm-todo-item${n === 0 ? " done" : ""}`} onClick={() => openTodo(go, key, page)}>
                <span className={`adm-todo-ic ${tone}`}><Icon aria-hidden /></span>
                <span className="adm-todo-txt"><b>{label}</b>{hint && <small>{hint}</small>}</span>
                <span className={`adm-todo-n ${tone}`}>{show(n)}</span>
                <ChevronRight className="adm-todo-go" aria-hidden />
              </button>
            );
          })}
        </section>

        {canPay && (
        <section className="adm-card adm-tx-card" aria-labelledby="adm-tx-h">
          <div className="adm-card-h">
            <h2 id="adm-tx-h" className="display">Giao dịch gần đây</h2>
            <button type="button" className="btn btn-s" onClick={() => go("payments")}>Xem tất cả</button>
          </div>
          {recent === undefined ? <p className="sub">Đang tải…</p>
            : recent === null ? <p className="empty-line">Không tải được danh sách giao dịch.</p>
            : recent.length === 0 ? <p className="empty-line">Chưa có giao dịch nào.</p>
            : (
              <div className="st-scroll">
                <table className="st-table stack-table adm-table">
                  <thead><tr><th>Mã giao dịch</th><th>Người mua</th><th>Gói</th><th className="num">Số tiền</th><th>Tạo lúc</th><th>Trạng thái</th></tr></thead>
                  <tbody>
                    {recent.map((t) => (
                      <tr key={t.id}>
                        <td data-label="Mã giao dịch"><b>{t.transactionCode}</b></td>
                        <td data-label="Người mua"><Payer t={t} /></td>
                        <td data-label="Gói">{planLabel(t)}</td>
                        <td data-label="Số tiền" className="num">{money(t.amount)}</td>
                        <td data-label="Tạo lúc">{fmt(t.createdAt)}</td>
                        <td data-label="Trạng thái"><PayPill status={t.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </section>
        )}
      </div>
    </Page>
  );
}
