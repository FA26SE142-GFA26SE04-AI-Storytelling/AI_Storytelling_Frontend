"use client";

import "@/app/styles/features/staff/AdminSystemSettings.css";
import { useCallback, useEffect, useState } from "react";
import { BookOpen, History, ListChecks, MessageCircle, Package, Pencil, PencilLine, RefreshCw, RotateCcw, Route, SlidersHorizontal, Trophy, WandSparkles, type LucideIcon } from "lucide-react";
import IconButton from "@/app/components/IconButton";
import { confirmDialog } from "@/app/lib/confirm";
import { useUnsavedGuard } from "@/app/lib/leaveGuard";
import { foldSearchText } from "@/app/lib/searchText";
import { useUrlQuery } from "@/app/lib/urlQuery";
import { systemSettingService, type SystemSetting } from "@/app/services/systemSettingService";
import PlanSettingsPanel, { IDLE_PANEL } from "./plan-settings/PlanSettingsPanel";
import { findPlanGroups, PLAN_SETTING_GROUPS } from "./plan-settings/planSettingGroups";
import { SystemSettingEditDialog, SystemSettingHistoryDialog } from "./SystemSettingDialogs";
import { resolveGroup, SystemSettingsNav, type NavGroup, type NavSection } from "./SystemSettingsNav";
import TaleSettingsPanel, { TALE_GROUP, taleMatches } from "./TaleSettingsPanel";
import { useAccessLookup, useAccessReady } from "./staffAccess";
import { Notice, Page, fmt, useAction } from "./ui";

const LOAD_ERROR = "Không tải được cấu hình.";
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

/** Nhóm vận hành cho cột trái, giữ thứ tự Backend trả. Nhóm Trợ lý kể chuyện có thêm các dòng tự vẽ (công tắc, số liệu). */
export const operationalNav = (items: SystemSetting[]): NavGroup[] =>
  groupSettings(items).map((g) => ({
    id: g.id, label: g.label, icon: GROUP_ICON[g.id] ?? SlidersHorizontal, count: g.items.length + (g.id === TALE_GROUP.id ? TALE_GROUP.items.length : 0),
  }));

/** Tên cấu hình không nói hết bước nào bị giới hạn, nên nhóm Thử lại AI kèm bảng phạm vi. */
const GROUP_SCOPE: Record<string, [step: string, rule: string][]> = {
  AiRetry: [
    ["Dàn ý, viết truyện", "Tạm khóa nút Thử lại khi AI lỗi liên tiếp đủ số lần. Hai bước đếm chung."],
    ["Học liệu, sửa độ dễ đọc", "Giới hạn số lần bấm Thử lại trong thời gian tạm khóa. Hai bước đếm chung."],
    ["Ảnh, giọng đọc", "Không áp dụng giới hạn thử lại của nhóm này."],
  ],
};

export function GroupScope({ group }: { group: string }) {
  const rows = GROUP_SCOPE[group];
  if (!rows) return null;
  return (
    <div className="sys-scope">
      <h4>Áp dụng cho bước nào</h4>
      <dl>{rows.map(([step, rule]) => <div key={step}><dt>{step}</dt><dd>{rule}</dd></div>)}</dl>
    </div>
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

const LEAVE_MESSAGE = "Bỏ các thay đổi chưa lưu? Các số bạn vừa sửa trong nhóm này sẽ mất.";

/**
 * Mọi cài đặt của Administrator ở một trang, gồm hai nguồn:
 * - Vận hành (`system.setting.manage`): danh mục, mô tả, khoảng cho phép do Backend trả; sửa từng số, có lý do và lịch sử.
 * - Gói, tác giả và AI (`payment.manage`): mỗi nhóm là một form lưu nhiều số cùng lúc.
 * Thiếu quyền nào thì không hiện và không gọi API của phần đó. Không hiện mã kỹ thuật của cấu hình.
 */
export default function AdminSystemSettings() {
  const ready = useAccessReady();
  const lookup = useAccessLookup();
  const canOperate = ready && lookup("system.setting.manage").state !== "Hidden";
  const canPlan = ready && lookup("payment.manage").state !== "Hidden";
  const [query, setQuery] = useUrlQuery();
  const [items, setItems] = useState<SystemSetting[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [panel, setPanel] = useState(IDLE_PANEL);
  const [version, setVersion] = useState(0);
  const [taleRefresh, setTaleRefresh] = useState(0);
  const [open, setOpen] = useState<{ key: string; mode: "edit" | "history" } | null>(null);
  const load = useCallback(async () => {
    try {
      const r = await systemSettingService.list();
      setFailed(!r.success);
      if (r.success) setItems(r.data ?? []);
      return r.success ? null : r.message || LOAD_ERROR;
    } catch (err: unknown) {
      setFailed(true);
      return err instanceof Error ? err.message : LOAD_ERROR;
    }
  }, []);
  const { note, setNote, busy, run } = useAction(load);
  const reloadItems = useCallback(async () => {
    setTaleRefresh((n) => n + 1);
    const error = await load();
    setNote(error ? { ok: false, text: error } : null);
  }, [load, setNote]);
  // Phụ thuộc boolean chứ không phải `lookup`: quyền được tải lại mỗi lần quay về cửa sổ.
  useEffect(() => { if (canOperate) void load().then((error) => { if (error) setNote({ ok: false, text: error }); }); }, [canOperate, load, setNote]);

  const shownItems = canOperate ? items : null;
  const operational = shownItems ? operationalNav(shownItems) : [];
  const waiting = canOperate && !items && !failed;
  const planGroups = canPlan ? PLAN_SETTING_GROUPS : [];
  const wanted = query.get("group");
  // Đang sửa dở hoặc đang lưu thì giữ nguyên nhóm, kể cả khi URL mất tham số (bấm lại mục này trên menu).
  const held = panel.dirty || panel.saving ? panel.groupId : null;
  const active = held ?? resolveGroup(wanted, waiting ? null : operational.map((g) => g.id), planGroups.map((g) => g.id));
  useEffect(() => { if (held && held !== wanted) setQuery({ group: held }); }, [held, wanted, setQuery]);
  useUnsavedGuard(panel.dirty, LEAVE_MESSAGE);

  const searching = search.trim() !== "";
  const planGroup = planGroups.find((g) => g.id === active);
  const matches = searching && canPlan ? findPlanGroups(search) : [];
  // Trợ lý kể chuyện là công tắc bật/tắt kèm số liệu nên tự tải và tự vẽ các dòng của mình.
  const taleSettings = shownItems?.filter((x) => x.group === TALE_GROUP.id) ?? [];
  const showTale = taleSettings.length > 0 && (searching ? taleMatches(search) || filterSettings(taleSettings, search).length > 0 : active === TALE_GROUP.id);
  const plainItems = shownItems?.filter((x) => x.group !== TALE_GROUP.id) ?? [];
  const shown = groupSettings(searching ? filterSettings(plainItems, search) : plainItems.filter((x) => x.group === active));
  const sections: NavSection[] = [
    { label: "Vận hành", groups: operational },
    {
      label: "Gói, tác giả và AI",
      groups: planGroups.map((g) => ({ id: g.id, label: g.label, icon: g.icon, count: g.fields.length, mark: g.id === panel.groupId ? panel.status : null })),
    },
  ];

  const canDiscard = async () => !panel.dirty || await confirmDialog(LEAVE_MESSAGE);
  const pick = async (id: string) => {
    if (id !== active) {
      if (!await canDiscard()) return;
      setPanel(IDLE_PANEL);
      setQuery({ group: id });
    }
    setSearch("");
  };
  const reload = async () => {
    if (planGroup) {
      if (!await canDiscard()) return;
      setPanel(IDLE_PANEL);
      setVersion((n) => n + 1);
    }
    if (canOperate && (!planGroup || !items)) await reloadItems();
  };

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
      {!ready ? <p className="sub">Đang tải cấu hình…</p> : <div className="sys-layout">
        <div className="sys-aside">
          <div className="sys-search">
            <input className="inp" type="search" placeholder="Tìm cấu hình hoặc vai trò" aria-label="Tìm cấu hình" value={search} onChange={(e) => setSearch(e.target.value)} />
            <IconButton icon={RefreshCw} label="Tải lại" disabled={panel.saving} onClick={() => void reload()} />
          </div>
          <SystemSettingsNav sections={sections} active={searching ? null : active} disabled={panel.saving} onPick={(id) => void pick(id)} />
        </div>
        <div className="sys-main">
          {waiting && (searching || !active) && <p className="sub">Đang tải cấu hình…</p>}
          {shown.map((g) => (
            <section key={g.id} className="sys-panel">
              <h3 className="display">{g.label}</h3>
              <GroupScope group={g.id} />
              <SettingList items={g.items} onEdit={(key) => show(key, "edit")} onHistory={(key) => show(key, "history")} />
            </section>
          ))}
          {showTale && <TaleSettingsPanel refresh={taleRefresh}>
            <SettingRows items={taleSettings} onEdit={(key) => show(key, "edit")} onHistory={(key) => show(key, "history")} />
          </TaleSettingsPanel>}
          {matches.map(({ group, fields }) => (
            <section key={group.id} className="sys-panel">
              <div className="sys-found-head">
                <h3 className="display">{group.label}</h3>
                <button type="button" className="btn btn-s" aria-label={`Mở nhóm ${group.label}`} disabled={panel.saving} onClick={() => void pick(group.id)}>Mở nhóm</button>
              </div>
              <ul className="sys-found">{fields.map((f) => <li key={f.key}>{f.label}</li>)}</ul>
            </section>
          ))}
          {searching && !waiting && !showTale && shown.length + matches.length === 0 && <p className="sub sys-empty">Không có cấu hình nào khớp “{search.trim()}”.</p>}
          {planGroup && <PlanSettingsPanel key={`${planGroup.id}:${version}`} group={planGroup} hidden={searching} onState={setPanel} />}
        </div>
      </div>}
      {current && open.mode === "edit" && <SystemSettingEditDialog key={current.key} setting={current} note={note} busy={busy}
        onClose={() => { setNote(null); setOpen(null); }} onSave={(value, reason) => void save(current, value, reason)} />}
      {current && open.mode === "history" && <SystemSettingHistoryDialog key={current.key} setting={current} onClose={() => setOpen(null)} />}
    </Page>
  );
}
