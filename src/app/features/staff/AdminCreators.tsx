"use client";

import { useEffect, useState } from "react";
import { Settings } from "lucide-react";
import IconButton from "@/app/components/IconButton";
import { useUrlQuery } from "@/app/lib/urlQuery";
import { adminCreatorService as svc } from "@/app/services/adminCreatorService";
import { parentIncomeAdminService } from "@/app/services/parentIncomeService";
import { CreatorAccountsTab } from "./CreatorAccountsTab";
import { CreatorApplicationsTab } from "./CreatorApplicationsTab";
import { AdminCreatorPayouts } from "./AdminCreatorPayouts";
import { ParentIncomeApplicationsTab } from "./ParentIncomeApplicationsTab";
import type { GoTo } from "./adminTodo";
import { useAccessLookup } from "./staffAccess";
import { Page } from "./ui";

type Tab = "apps" | "accounts" | "payouts";
const TABS: { id: Tab; label: string; permission: string }[] = [
  { id: "apps", label: "Đơn đăng ký", permission: "creator.application.review" },
  { id: "accounts", label: "Tài khoản", permission: "creator.account.manage" },
  { id: "payouts", label: "Chi trả", permission: "creator.payout.manage" },
];

type Kind = "creators" | "parents";
const KINDS: { id: Kind; label: string; pending: string }[] = [
  { id: "creators", label: "Nhà sáng tạo", pending: "đơn nhà sáng tạo chờ duyệt" },
  { id: "parents", label: "Phụ huynh nhận thu nhập", pending: "đơn phụ huynh chờ duyệt" },
];

/** Luồng 5 — Content Creator: duyệt đơn đăng ký (của Creator và của phụ huynh nhận thu nhập) và quản lý tài khoản (M5), cấp đối tác (5g), chi trả (5h). Mỗi tab theo quyền của nó. */
export function AdminCreators({ go }: { go?: GoTo } = {}) {
  const lookup = useAccessLookup();
  const tabs = TABS.filter((t) => lookup(t.permission).state !== "Hidden");
  const [query, setQuery] = useUrlQuery();
  const picked = query.get("tab") ?? "apps";
  const setTab = (t: Tab) => setQuery({ tab: t === "apps" ? null : t, kind: null });
  const kind: Kind = query.get("kind") === "parents" ? "parents" : "creators";
  const tab = tabs.some((t) => t.id === picked) ? picked : tabs[0]?.id;
  const canReview = tabs.some((t) => t.id === "apps");
  const [pending, setPending] = useState<Record<Kind, number>>({ creators: 0, parents: 0 });
  const pendingTotal = pending.creators + pending.parents;
  const [recount, setRecount] = useState(0);
  // Thu nhập, lượt đọc hợp lệ, tiêu chí đối tác lưu chung cấu hình thanh toán nên theo quyền payment.manage.
  const canSettings = lookup("payment.manage").state !== "Hidden";

  useEffect(() => {
    if (!canReview) return;
    let alive = true;
    const count = (of: Kind, load: Promise<{ success: boolean; data: { totalCount: number } | null }>) => void load.then((r) => {
      const total = r.success ? r.data?.totalCount : undefined;
      if (alive && total !== undefined) setPending((now) => ({ ...now, [of]: total }));
    });
    count("creators", svc.applications({ status: "Pending", pageSize: 1 }));
    count("parents", parentIncomeAdminService.applications({ status: "Pending", pageSize: 1 }));
    return () => { alive = false; };
  }, [recount, canReview]);

  return (
    <Page
      title="Nhà sáng tạo nội dung"
      actions={canSettings && <IconButton icon={Settings} label="Cài đặt nhà sáng tạo" className="btn btn-s" onClick={() => go?.("system-settings", null, { group: "author-income" })} />}
    >
      <div className="seg" role="tablist" aria-label="Nhà sáng tạo nội dung" style={{ maxWidth: 360 }}>
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>
            {t.label}{t.id === "apps" && pendingTotal > 0 && <> <span className="pill gold-pill" aria-label={`${pendingTotal} đơn chờ duyệt`}>{pendingTotal}</span></>}
          </button>
        ))}
      </div>
      {tab === "apps" && <>
        <div className="seg" role="radiogroup" aria-label="Loại đơn" style={{ maxWidth: 460 }}>
          {KINDS.map((k) => (
            <button key={k.id} type="button" role="radio" data-kind={k.id} aria-checked={kind === k.id} className={kind === k.id ? "on" : ""} onClick={() => setQuery({ kind: k.id === "parents" ? k.id : null })}>
              {k.label}{pending[k.id] > 0 && <> <span className="pill gold-pill" aria-label={`${pending[k.id]} ${k.pending}`}>{pending[k.id]}</span></>}
            </button>
          ))}
        </div>
        {kind === "parents"
          ? <ParentIncomeApplicationsTab onChanged={() => setRecount((n) => n + 1)} />
          : <CreatorApplicationsTab onChanged={() => setRecount((n) => n + 1)} />}
      </>}
      {tab === "accounts" && <CreatorAccountsTab />}
      {tab === "payouts" && <AdminCreatorPayouts />}
    </Page>
  );
}
