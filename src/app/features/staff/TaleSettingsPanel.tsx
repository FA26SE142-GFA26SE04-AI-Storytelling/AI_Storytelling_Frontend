"use client";

import "@/app/styles/features/staff/TaleSettingsPanel.css";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { History, Power } from "lucide-react";
import Dialog from "@/app/components/Dialog";
import IconButton from "@/app/components/IconButton";
import Pager from "@/app/components/Pager";
import RankedBars from "@/app/components/stats/RankedBars";
import { foldSearchText } from "@/app/lib/searchText";
import { taleOperationsService, type TaleOperations, type TalePeriod, type TaleState, type TaleUnansweredReason } from "@/app/services/taleOperationsService";
import type { SystemSettingHistory } from "@/app/services/systemSettingService";
import type { PagedResult } from "@/app/types/backendContracts";
import { Notice, ReasonField, fmt, useAction, type Note } from "./ui";

/** Các dòng của nhóm, dùng cho số đếm ở danh sách nhóm và ô tìm kiếm. */
const ROWS = {
  status: { name: "Hoạt động của Tale", text: "Trợ lý trả lời câu hỏi của bé trong lúc nghe truyện. Tắt ở đây là tắt với mọi bé." },
  turns: { name: "Lượt nói với Tale", text: "Số lần bé hỏi hoặc bấm nút nhờ Tale." },
  answered: { name: "Đáp được", text: "Phần lượt nói mà Tale làm được điều bé cần." },
  reply: { name: "Thời gian đáp thường gặp", text: "Từ lúc bé nói xong tới khi có câu đáp; một nửa số lượt nhanh hơn mức này." },
  missed: { name: "Câu chưa đáp được", text: "Lý do Tale chưa trả lời được bé." },
};
export const TALE_GROUP = { id: "Tale", label: "Trợ lý kể chuyện", items: Object.values(ROWS) };
/** Gõ không dấu vẫn khớp, như các cấu hình khác. */
export const taleMatches = (text: string) =>
  foldSearchText([TALE_GROUP.label, "Phụ huynh", ...TALE_GROUP.items.map((x) => x.name)].join("\n")).includes(foldSearchText(text.trim()));

const PERIODS: { id: TalePeriod; label: string }[] = [
  { id: "24h", label: "24 giờ" }, { id: "7d", label: "7 ngày" }, { id: "30d", label: "30 ngày" },
];
const STATES: Record<TaleState, { value: string; effect: string }> = {
  Running: { value: "Đang bật", effect: "Hiện tại: bé hỏi được Tale, nếu phụ huynh cho phép." },
  PausedByAdmin: { value: "Đang tắt", effect: "Hiện tại: bé vẫn nghe truyện bình thường, chỉ không hỏi được Tale." },
  NotDeployed: { value: "Chưa mở", effect: "Đội kỹ thuật cần mở ở cấu hình deploy sau khi đủ xác nhận từ Google. Chưa mở thì không bật được ở đây." },
};
const REASONS: Record<TaleUnansweredReason, string> = {
  NotReachedYet: "Truyện chưa kể tới đoạn đó",
  NotInStory: "Truyện không nói tới",
  AiFailed: "AI lỗi, quá thời gian hoặc quá số lượt",
  Rejected: "Câu trả lời bị kiểm tra loại",
  Other: "Chưa hiểu câu hỏi hoặc lý do khác",
};
const STALE_MESSAGE = "Người khác vừa đổi trạng thái này. Xem lại trạng thái mới rồi thử lại nếu vẫn cần.";

const count = (n: number) => n.toLocaleString("vi-VN");

function Row({ row, value, unit = "", children, side }: { row: { name: string; text: string }; value: string | null; unit?: string; children?: ReactNode; side?: ReactNode }) {
  return (
    <li className="sys-row">
      <div className="sys-text"><h4>{row.name}</h4><p>{row.text}</p>{children}</div>
      <div className="sys-value">{value === null ? <small>Chưa có số liệu</small> : <span className="sys-num"><b>{value}</b> {unit && <span>{unit}</span>}</span>}</div>
      <div className="sys-side">{side}</div>
    </li>
  );
}

/** Các dòng cùng kiểu với những cấu hình khác: tên và giải thích, giá trị, thao tác. */
export function TaleRows({ data, busy, onToggle, onHistory, children }: { data: TaleOperations; busy: boolean; onToggle: () => void; onHistory: () => void; children?: ReactNode }) {
  const state = STATES[data.state];
  const change = data.lastChange;
  const none = data.turns === 0;
  const missed = data.turns - data.answered;
  const seconds = data.medianReplyMs === null ? null : (data.medianReplyMs / 1000).toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (
    <ul className="sys-list tale-list" data-state={data.state}>
      <Row row={ROWS.status} value={state.value} side={<>
        <div className="row">
          {data.state !== "NotDeployed" && <button type="button" className="btn btn-s" disabled={busy} onClick={onToggle}><Power className="ic" aria-hidden="true" />{data.enabled ? "Tắt" : "Bật lại"}</button>}
          <IconButton icon={History} label={`Lịch sử ${ROWS.status.name}`} className="btn btn-g" onClick={onHistory} />
        </div>
        <small>{change ? <>{change.changedByName ?? "Hệ thống"} {data.enabled ? "bật lại" : "tắt"}<br />{fmt(change.changedAt)}</> : "Chưa ai sửa"}</small>
      </>}>
        <p className="sys-effect">{state.effect}</p>
        {change?.reason && <p className="sys-effect">Lý do lần đổi gần nhất: {change.reason}</p>}
        <div className="sys-meta"><span className="sys-roles">Ảnh hưởng: <span className="pill draft">Phụ huynh</span></span></div>
      </Row>
      {children}
      <Row row={ROWS.turns} value={none ? null : count(data.turns)} unit="lượt" />
      <Row row={ROWS.answered} value={none ? null : `${Math.round((data.answered / data.turns) * 100)}%`} />
      <Row row={ROWS.reply} value={seconds} unit="giây" />
      <Row row={ROWS.missed} value={none ? null : count(missed)} unit="lượt">
        {missed > 0 && <RankedBars format={count} rows={data.unanswered.map((x) => ({ key: x.reason, label: REASONS[x.reason] ?? REASONS.Other, value: x.count, share: null }))} />}
      </Row>
    </ul>
  );
}

/** Dòng phiên bản đầu do hệ thống tạo, không phải ai bật nên không hiện. */
export function TaleHistory({ rows }: { rows: SystemSettingHistory[] }) {
  const changes = rows.filter((x) => x.oldValue !== null);
  if (changes.length === 0) return <p className="sub">Chưa ai bật hay tắt Tale.</p>;
  return (
    <ul className="tale-history">
      {changes.map((x) => (
        <li key={x.version}>
          <time dateTime={x.changedAt}>{fmt(x.changedAt)}</time>
          <span className={`pill ${x.newValue ? "ok" : "flag"}`}>{x.newValue ? "Bật" : "Tắt"}</span>
          <span className="tale-history-text"><b>{x.changedByName ?? "Hệ thống"}</b>{x.reason && <>: {x.reason}</>}</span>
        </li>
      ))}
    </ul>
  );
}

function TaleHistoryDialog({ onClose }: { onClose: () => void }) {
  const [page, setPage] = useState(1);
  const [list, setList] = useState<PagedResult<SystemSettingHistory> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    void taleOperationsService.history(page).then((r) => {
      if (!alive) return;
      setError(r.success ? "" : r.message);
      if (r.success) setList(r.data);
    });
    return () => { alive = false; };
  }, [page]);
  return (
    <Dialog title={`Lịch sử: ${ROWS.status.name}`} onClose={onClose} wide>
      {error && <Notice note={{ ok: false, text: error }} />}
      {!list && !error && <p className="sub">Đang tải lịch sử…</p>}
      {list && <TaleHistory rows={list.items} />}
      {list && <Pager page={list.pageIndex} totalPages={list.totalPages} hasPrev={list.hasPreviousPage} hasNext={list.hasNextPage} onPage={setPage} />}
    </Dialog>
  );
}

export function TaleSwitchDialog({ enabled, note, busy, onClose, onConfirm }: {
  enabled: boolean; note: Note; busy: boolean; onClose: () => void; onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const ready = reason.trim() !== "" && !busy;
  return (
    <Dialog title={enabled ? "Tắt Tale?" : "Bật lại Tale?"} onClose={onClose}>
      <form className="sys-form" onSubmit={(e) => { e.preventDefault(); if (ready) onConfirm(reason.trim()); }}>
        <p className="sys-dlg-desc">{enabled
          ? "Từ lần hỏi kế tiếp, mọi bé sẽ không hỏi được Tale. Truyện đang nghe vẫn kể tiếp."
          : "Bé mở truyện sau lúc này sẽ hỏi được Tale, nếu phụ huynh cho phép."}</p>
        <ReasonField label="Lý do" value={reason} onChange={setReason} />
        <Notice note={note} />
        <div className="row">
          <button type="button" className="btn btn-g" onClick={onClose}>Huỷ</button>
          <span className="grow" />
          <button type="submit" className="btn btn-p" disabled={!ready}>{enabled ? "Tắt Tale" : "Bật lại Tale"}</button>
        </div>
      </form>
    </Dialog>
  );
}

/** Nhóm "Trợ lý kể chuyện" trong Cấu hình hệ thống. `children` là các dòng cấu hình số của nhóm; `refresh` tăng khi Admin bấm Tải lại của trang. */
export default function TaleSettingsPanel({ refresh, children }: { refresh: number; children?: ReactNode }) {
  const [period, setPeriod] = useState<TalePeriod>("24h");
  const [data, setData] = useState<TaleOperations | null>(null);
  const [open, setOpen] = useState<"switch" | "history" | null>(null);
  const request = useRef(0);

  const load = useCallback(async () => {
    const mine = ++request.current;
    const r = await taleOperationsService.get(period);
    // Bấm nhanh qua nhiều khoảng thời gian: bỏ kết quả của lần bấm cũ.
    if (mine !== request.current) return null;
    if (r.success && r.data) setData(r.data);
    return r.success ? null : r.message;
  }, [period]);
  const { note, setNote, busy, run } = useAction(load);
  useEffect(() => { void load().then((error) => { if (error) setNote({ ok: false, text: error }); }); }, [load, setNote, refresh]);

  const toggle = async (reason: string) => {
    if (!data) return;
    const turnOn = !data.enabled;
    const ok = await run(async () => {
      const r = await taleOperationsService.setEnabled(turnOn, data.version, reason);
      return r.status === 409 ? { ...r, message: STALE_MESSAGE } : r;
    }, turnOn ? "Đã bật lại Tale." : "Đã tắt Tale.");
    if (ok) setOpen(null);
  };

  return (
    <section className="sys-panel">
      <div className="tale-head">
        <h3 className="display">{TALE_GROUP.label}</h3>
        <span className="grow" />
        <div className="seg" role="group" aria-label="Khoảng thời gian của số liệu">
          {PERIODS.map((p) => <button key={p.id} type="button" aria-pressed={period === p.id} className={period === p.id ? "on" : ""} onClick={() => setPeriod(p.id)}>{p.label}</button>)}
        </div>
      </div>
      {open !== "switch" && <Notice note={note} />}
      {!data && !note && <p className="sub sys-empty">Đang tải…</p>}
      {data && <TaleRows data={data} busy={busy} onToggle={() => { setNote(null); setOpen("switch"); }} onHistory={() => setOpen("history")}>{children}</TaleRows>}
      {data && open === "switch" && <TaleSwitchDialog key={data.version} enabled={data.enabled} note={note} busy={busy}
        onClose={() => { setNote(null); setOpen(null); }} onConfirm={(reason) => void toggle(reason)} />}
      {open === "history" && <TaleHistoryDialog onClose={() => setOpen(null)} />}
    </section>
  );
}
