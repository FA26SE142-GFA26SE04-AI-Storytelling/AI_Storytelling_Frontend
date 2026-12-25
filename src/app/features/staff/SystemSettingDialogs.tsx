"use client";

import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import Dialog from "@/app/components/Dialog";
import Pager from "@/app/components/Pager";
import { systemSettingService, type SystemSetting, type SystemSettingHistory } from "@/app/services/systemSettingService";
import type { PagedResult } from "@/app/types/backendContracts";
import { Notice, fmt, type Note } from "./ui";

const MAX_REASON = 500;

/** Đối chiếu giá trị và lý do đang nhập với cấu hình hiện tại. `error` chỉ nói về giá trị. */
export function settingDraft(setting: SystemSetting, text: string, reason: string) {
  const value = /^\d+$/.test(text.trim()) ? Number(text) : NaN;
  const inRange = value >= setting.min && value <= setting.max;
  const changed = value !== setting.value;
  const trimmed = reason.trim();
  return {
    value,
    changed,
    error: inRange ? null : `Nhập số nguyên từ ${setting.min} đến ${setting.max} ${setting.unit}.`,
    valid: changed && inRange && trimmed.length > 0 && trimmed.length <= MAX_REASON,
  };
}

/** Popup đổi giá trị. `setting` luôn là bản mới nhất trang vừa tải, nên sau lỗi trùng phiên bản chỉ cần bấm Lưu lại. */
export function SystemSettingEditDialog({ setting, note, busy, onClose, onSave }: {
  setting: SystemSetting;
  note: Note;
  busy: boolean;
  onClose: () => void;
  onSave: (value: number, reason: string) => void;
}) {
  const [text, setText] = useState(String(setting.value));
  const [reason, setReason] = useState("");
  const draft = settingDraft(setting, text, reason);
  return (
    <Dialog title={`Sửa: ${setting.name}`} onClose={onClose}>
      <form className="sys-form" onSubmit={(e) => { e.preventDefault(); if (draft.valid && !busy) onSave(draft.value, reason.trim()); }}>
        <p className="sys-dlg-desc">{setting.description}</p>
        <div className="field">
          <label className="lbl" htmlFor="sys-value">Giá trị mới</label>
          <div className="sys-input">
            <input id="sys-value" className="inp" type="number" min={setting.min} max={setting.max} step={1} value={text} aria-describedby="sys-range"
              aria-invalid={draft.error !== null} onChange={(e) => setText(e.target.value)} />
            <span>{setting.unit}</span>
            {text !== String(setting.defaultValue) && <button type="button" className="btn btn-g" onClick={() => setText(String(setting.defaultValue))}><RotateCcw className="ic" />Về mặc định</button>}
          </div>
          <small id="sys-range" className={draft.error ? "sys-error" : "sub"}>
            {draft.error ?? `Từ ${setting.min} đến ${setting.max} ${setting.unit}. Đang dùng ${setting.value} ${setting.unit}. Mặc định ${setting.defaultValue} ${setting.unit}.`}
          </small>
        </div>
        <label className="field">
          <span className="lbl">Lý do thay đổi ({reason.length}/{MAX_REASON})</span>
          <textarea className="inp" rows={3} maxLength={MAX_REASON} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <Notice note={note} />
        <div className="row">
          <button type="button" className="btn btn-g" onClick={onClose}>Huỷ</button>
          <span className="grow" />
          {draft.changed && <button type="submit" className="btn btn-p" disabled={busy || !draft.valid}>Lưu</button>}
        </div>
      </form>
    </Dialog>
  );
}

export function HistoryTable({ rows, unit }: { rows: SystemSettingHistory[]; unit: string }) {
  return (
    <table className="st-table stack-table">
      <thead><tr><th>Phiên bản</th><th>Giá trị</th><th>Lý do</th><th>Người sửa</th><th>Thời điểm</th></tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.version}>
            <td data-label="Phiên bản">{r.version}</td>
            <td data-label="Giá trị">{r.oldValue === null
              ? <span><b>{r.newValue} {unit}</b><br /><small className="sub">Giá trị ban đầu</small></span>
              : <span>{r.oldValue} {unit} → <b>{r.newValue} {unit}</b></span>}</td>
            <td data-label="Lý do" className="sys-reason">{r.reason || "—"}</td>
            <td data-label="Người sửa">{r.changedByName || "Hệ thống"}</td>
            <td data-label="Thời điểm">{fmt(r.changedAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function SystemSettingHistoryDialog({ setting, onClose }: { setting: SystemSetting; onClose: () => void }) {
  const [page, setPage] = useState(1);
  const [list, setList] = useState<PagedResult<SystemSettingHistory> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    void systemSettingService.history(setting.key, page).then((r) => {
      if (!alive) return;
      setError(r.success ? "" : r.message);
      if (r.success) setList(r.data);
    });
    return () => { alive = false; };
  }, [setting.key, page]);
  return (
    <Dialog title={`Lịch sử: ${setting.name}`} onClose={onClose} wide>
      {error && <Notice note={{ ok: false, text: error }} />}
      {!list && !error && <p className="sub">Đang tải lịch sử…</p>}
      {list && <div className="sys-history"><HistoryTable rows={list.items} unit={setting.unit} /></div>}
      {list && <Pager page={list.pageIndex} totalPages={list.totalPages} hasPrev={list.hasPreviousPage} hasNext={list.hasNextPage} onPage={setPage} />}
    </Dialog>
  );
}
