"use client";

import "@/app/styles/features/staff/AdminSystemSettings.css";
import { useCallback, useEffect, useState } from "react";
import { BookOpen, History, ListChecks, MessageCircle, Package, Pencil, PencilLine, RefreshCw, RotateCcw, Route, SlidersHorizontal, Trophy, WandSparkles, type LucideIcon } from "lucide-react";
import IconButton from "@/app/components/IconButton";
import { foldSearchText } from "@/app/lib/searchText";
import { systemSettingService, type SystemSetting } from "@/app/services/systemSettingService";
import { SystemSettingEditDialog, SystemSettingHistoryDialog } from "./SystemSettingDialogs";
import TaleSettingsPanel, { TALE_GROUP, taleMatches } from "./TaleSettingsPanel";
import { Notice, Page, fmt, useAction } from "./ui";

/** Popup tự nhận giá trị mới nên không bảo người dùng tải lại trang như câu của Backend. */
const STALE_MESSAGE = "Người khác vừa đổi cấu hình này. Xem lại giá trị đang dùng ở trên rồi bấm Lưu nếu vẫn muốn đổi.";

/** Tìm theo tên, nhóm, công việc hoặc vai trò bị ảnh hưởng; gõ không dấu vẫn khớp. */
export function filterSettings(items: SystemSetting[], text: string): SystemSetting[] {
  const term = foldSearchText(text.trim());
  if (!term) return items;
  return items.filter((x) =>
    foldSearchText([x.name, x.groupLabel, x.usedFor, ...x.affectedRoles.map((r) => r.name)].join("\n")).includes(term));
}

export type SettingGroup = { id: string; label: string; items: SystemSetting[] };
/** Gom theo nhóm, giữ thứ tự Backend trả. */
export const groupSettings = (items: SystemSetting[]): SettingGroup[] =>
  [...new Set(items.map((x) => x.group))].map((id) => {
    const rows = items.filter((x) => x.group === id);
    return { id, label: rows[0].groupLabel, items: rows };
  });

/** Backend ghép lời giải thích và câu "Hiện tại: …" thành một đoạn; tách ra để hiện thành hai dòng. */
export function splitDescription(text: string): [string, string] {
  const at = text.indexOf(" Hiện tại:");
  return at < 0 ? [text, ""] : [text.slice(0, at), text.slice(at + 1)];
}

const GROUP_ICON: Record<string, LucideIcon> = {
  Moderation: ListChecks, MinorRevision: PencilLine, AiFix: WandSparkles, Event: Trophy, Roadmap: Route, AiRetry: RotateCcw,
  Story: BookOpen, Subscription: Package, Tale: MessageCircle,
};

export function SettingGroupNav({ groups, active, onPick }: { groups: { id: string; label: string; items: readonly unknown[] }[]; active: string | null; onPick: (id: string) => void }) {
  return (
    <nav className="sys-nav" aria-label="Nhóm cấu hình">
      {groups.map(({ id, label, items }) => {
        const Icon = GROUP_ICON[id] ?? SlidersHorizontal;
        return (
          <button key={id} type="button" aria-pressed={id === active} className={id === active ? "on" : ""} onClick={() => onPick(id)}>
            <Icon className="ic" aria-hidden="true" /><span>{label}</span><small>{items.length}</small>
          </button>
        );
      })}
    </nav>
  );
}

export function SettingList({ items, onEdit, onHistory }: {
  items: SystemSetting[];
  onEdit: (key: string) => void;
  onHistory: (key: string) => void;
}) {
  return (
    <ul className="sys-list"><SettingRows items={items} onEdit={onEdit} onHistory={onHistory} /></ul>
  );
}

/** Các dòng cấu hình, không kèm thẻ danh sách để nhóm Trợ lý kể chuyện chèn vào danh sách của mình. */
export function SettingRows({ items, onEdit, onHistory }: Parameters<typeof SettingList>[0]) {
  return (
    <>
      {items.map((x) => {
        const [lead, effect] = splitDescription(x.description);
        return (
          <li key={x.key} className="sys-row">
            <div className="sys-text">
              <h4>{x.name}</h4>
              <p>{lead}</p>
              {effect && <p className="sys-effect">{effect}</p>}
              <div className="sys-meta">
                <span>Dùng cho: {x.usedFor}</span>
                <span className="sys-roles">Ảnh hưởng: {x.affectedRoles.map((r) => <span key={r.name} className="pill draft">{r.name}</span>)}</span>
              </div>
            </div>
            <div className="sys-value">
              <span className="sys-num"><b>{x.value}</b> <span>{x.unit}</span></span>
              {x.value === x.defaultValue
                ? <small>Đang dùng mặc định</small>
                : <small className="changed">Mặc định {x.defaultValue} {x.unit}</small>}
            </div>
            <div className="sys-side">
              <div className="row">
                <button type="button" className="btn btn-s" aria-label={`Sửa ${x.name}`} onClick={() => onEdit(x.key)}><Pencil className="ic" aria-hidden="true" />Sửa</button>
                <IconButton icon={History} label={`Lịch sử ${x.name}`} className="btn btn-g" onClick={() => onHistory(x.key)} />
              </div>
              <small>{x.updatedByName ? <>{x.updatedByName} sửa<br />{fmt(x.updatedAt)}</> : "Chưa ai sửa"}</small>
            </div>
          </li>
        );
      })}
    </>
  );
}

/** Administrator xem và sửa các cấu hình vận hành; danh mục, mô tả và khoảng cho phép đều do Backend trả. Không hiện mã kỹ thuật của cấu hình. */
export default function AdminSystemSettings() {
  const [items, setItems] = useState<SystemSetting[] | null>(null);
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [open, setOpen] = useState<{ key: string; mode: "edit" | "history" } | null>(null);
  const load = useCallback(async () => {
    const r = await systemSettingService.list();
    if (r.success) setItems(r.data ?? []);
    return r.success ? null : r.message;
  }, []);
  const { note, setNote, busy, run } = useAction(load);
  const reload = useCallback(async () => {
    setRefresh((n) => n + 1);
    const error = await load();
    setNote(error ? { ok: false, text: error } : null);
  }, [load, setNote]);
  useEffect(() => { void load().then((error) => { if (error) setNote({ ok: false, text: error }); }); }, [load, setNote]);

  // Đang tìm thì hiện kết quả của mọi nhóm; không tìm thì chỉ hiện nhóm đang mở.
  const searching = search.trim() !== "";
  const groups = items && groupSettings(items.filter((x) => x.group !== TALE_GROUP.id));
  const taleSettings = items?.filter((x) => x.group === TALE_GROUP.id) ?? [];
  const taleGroup = { ...TALE_GROUP, items: [...TALE_GROUP.items, ...taleSettings] };
  // Trợ lý kể chuyện là công tắc bật/tắt kèm số liệu nên tự tải và tự vẽ các dòng của mình.
  const active = searching || !groups ? null : group === TALE_GROUP.id ? group : (groups.find((g) => g.id === group) ?? groups[0])?.id ?? null;
  const shown = items && groups && (searching ? groupSettings(filterSettings(items.filter((x) => x.group !== TALE_GROUP.id), search)) : groups.filter((g) => g.id === active));
  const showTale = searching ? taleMatches(search) || filterSettings(taleSettings, search).length > 0 : active === TALE_GROUP.id;
  const current = open && items?.find((x) => x.key === open.key);
  const show = (key: string, mode: "edit" | "history") => { setNote(null); setOpen({ key, mode }); };
  // `run` luôn tải lại danh sách, nên khi trùng phiên bản popup nhận ngay giá trị và phiên bản mới.
  const save = async (setting: SystemSetting, value: number, reason: string) => {
    const ok = await run(async () => {
      const r = await systemSettingService.update(setting.key, { value, version: setting.version, reason });
      return r.status === 409 ? { ...r, message: STALE_MESSAGE } : r;
    }, `Đã lưu ${setting.name}.`);
    if (ok) setOpen(null);
  };

  return (
    <Page title="Cấu hình hệ thống">
      {!open && <Notice note={note} />}
      {!items && !note && <p className="sub">Đang tải cấu hình…</p>}
      {groups && shown && <div className="sys-layout">
        <div className="sys-aside">
          <div className="sys-search">
            <input className="inp" type="search" placeholder="Tìm cấu hình hoặc vai trò" aria-label="Tìm cấu hình" value={search} onChange={(e) => setSearch(e.target.value)} />
            <IconButton icon={RefreshCw} label="Tải lại" onClick={() => void reload()} />
          </div>
          <SettingGroupNav groups={[...groups, taleGroup]} active={active} onPick={(id) => { setSearch(""); setGroup(id); }} />
        </div>
        <div className="sys-main">
          {shown.map((g) => (
            <section key={g.id} className="sys-panel">
              <h3 className="display">{g.label}</h3>
              <SettingList items={g.items} onEdit={(key) => show(key, "edit")} onHistory={(key) => show(key, "history")} />
            </section>
          ))}
          {showTale && <TaleSettingsPanel refresh={refresh}>
            <SettingRows items={taleSettings} onEdit={(key) => show(key, "edit")} onHistory={(key) => show(key, "history")} />
          </TaleSettingsPanel>}
          {shown.length === 0 && !showTale && <p className="sub sys-empty">Không có cấu hình nào khớp “{search.trim()}”.</p>}
        </div>
      </div>}
      {current && open.mode === "edit" && <SystemSettingEditDialog key={current.key} setting={current} note={note} busy={busy}
        onClose={() => { setNote(null); setOpen(null); }} onSave={(value, reason) => void save(current, value, reason)} />}
      {current && open.mode === "history" && <SystemSettingHistoryDialog key={current.key} setting={current} onClose={() => setOpen(null)} />}
    </Page>
  );
}
