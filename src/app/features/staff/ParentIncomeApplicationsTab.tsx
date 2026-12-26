"use client";

import { useEffect, useState } from "react";
import { Eye } from "lucide-react";
import IconButton from "@/app/components/IconButton";
import Pager from "@/app/components/Pager";
import { useRiseIn } from "@/app/lib/motion";
import { showToast } from "@/app/lib/toast";
import { parentIncomeAdminService as svc } from "@/app/services/parentIncomeService";
import type { AdminParentIncomeApplication, ParentIncomeApplicationStatus } from "@/app/types/parentIncome";
import type { PagedResult } from "@/app/types/story";
import { INCOME_PILL, ParentIncomeApplicationDialog } from "./ParentIncomeApplicationDialog";
import { fmt } from "./ui";

const FILTERS: [ParentIncomeApplicationStatus, string][] = [["Pending", "Chờ duyệt"], ["Approved", "Đã duyệt"], ["Rejected", "Từ chối"]];
const EMPTY: Record<ParentIncomeApplicationStatus, string> = { Pending: "Không có đơn nào chờ duyệt.", Approved: "Chưa có đơn nào được duyệt.", Rejected: "Chưa có đơn nào bị từ chối." };

/** Đơn nhận thu nhập của phụ huynh: lọc theo trạng thái, mở popup để xử lý. `onChanged` để trang cha đếm lại đơn chờ. */
export function ParentIncomeApplicationsTab({ onChanged }: { onChanged: () => void }) {
  const [status, setStatus] = useState<ParentIncomeApplicationStatus>("Pending");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [list, setList] = useState<PagedResult<AdminParentIncomeApplication> | null>(null);
  const [open, setOpen] = useState<AdminParentIncomeApplication | null>(null);
  const bodyRef = useRiseIn<HTMLTableSectionElement>("tr", [list]);

  useEffect(() => {
    let alive = true;
    void svc.applications({ status, pageIndex: page, pageSize: 20 }).then((r) => {
      if (!alive) return;
      setList(r.success ? r.data : null);
      if (!r.success) showToast(r.message || "Không tải được danh sách đơn nhận thu nhập.", "err");
    });
    return () => { alive = false; };
  }, [status, page, reload]);

  return <>
    <div className="st-filters">
      <div className="seg" role="radiogroup" aria-label="Lọc đơn theo trạng thái" style={{ maxWidth: 360, flex: 1 }}>
        {FILTERS.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={status === v} className={status === v ? "on" : ""} onClick={() => { setStatus(v); setPage(1); }}>{l}</button>)}
      </div>
    </div>
    <div className="st-card st-scroll">
      <table className="st-table stack-table">
        <thead><tr><th>Họ tên</th><th>Bút danh</th><th>Nộp lúc</th><th>Thu nhập</th><th /></tr></thead>
        <tbody ref={bodyRef}>
          {list?.items.map((a) => (
            <tr key={a.id}>
              <td data-label="Họ tên">{a.applicantFullName}</td>
              <td data-label="Bút danh">{a.penName || "—"}</td>
              <td data-label="Nộp lúc">{fmt(a.createdAt)}</td>
              <td data-label="Thu nhập"><span className={`pill ${INCOME_PILL[a.incomeStatus][0]}`}>{INCOME_PILL[a.incomeStatus][1]}</span></td>
              <td data-label=""><IconButton icon={Eye} label={`Xem đơn của ${a.applicantFullName}`} onClick={() => setOpen(a)} /></td>
            </tr>
          ))}
          {list && list.items.length === 0 && <tr><td colSpan={5} className="sub">{EMPTY[status]}</td></tr>}
        </tbody>
      </table>
      {list && <Pager page={list.pageIndex} totalPages={list.totalPages} hasPrev={list.hasPreviousPage} hasNext={list.hasNextPage} onPage={setPage} />}
    </div>
    {open && <ParentIncomeApplicationDialog id={open.id} onClose={() => setOpen(null)} onDone={() => { setOpen(null); setReload((n) => n + 1); onChanged(); }} />}
  </>;
}
