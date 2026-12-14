"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Award, Check, ImageUp, PencilLine, Plus, Send, Trash2, X, Ban } from "lucide-react";
import Dialog from "@/app/components/Dialog";
import Pager from "@/app/components/Pager";
import Select from "@/app/components/Select";
import { confirmDialog } from "@/app/lib/confirm";
import {
  adminBadgeService, moderatorBadgeService,
  type BadgeCriteriaType, type BadgeDefinition, type BadgeStatus, type BadgeWriteRequest,
} from "@/app/services/badgeService";
import type { PagedResult } from "@/app/types/backendContracts";
import { ADMIN_TODO_CHANGED } from "./adminTodo";
import { Notice, Page, ReasonField, fmt, useAction } from "./ui";

type Role = "Moderator" | "Administrator";
export type BadgeAction = "edit" | "delete" | "submit" | "approve" | "reject" | "retire";

/** Nút hiện cho từng vai trò theo trạng thái; backend vẫn tự chặn thao tác sai trạng thái. */
export function badgeActions(role: Role, status: BadgeStatus): BadgeAction[] {
  if (role === "Moderator") return status === "Draft" ? ["edit", "delete", "submit"] : [];
  if (status === "PendingApproval") return ["approve", "reject"];
  return status === "Active" ? ["retire"] : [];
}

const CODE_MAX = 100;
/**
 * Mã huy hiệu tự tạo từ tên tiếng Việt ("Mọt sách" → "MOT_SACH") để Moderator không phải gõ mã tiếng Anh.
 * `attempt` > 1 thêm hậu tố "_2", "_3"… khi mã đã có; kết quả luôn khớp ^[A-Z0-9_]{3,100}$ của backend.
 */
export function badgeCodeFromName(name: string, attempt = 1): string {
  let base = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "D")
    .toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (base.length < 3) base = base ? `HUY_HIEU_${base}` : "HUY_HIEU";
  const suffix = attempt > 1 ? `_${attempt}` : "";
  return base.slice(0, CODE_MAX - suffix.length).replace(/_+$/, "") + suffix;
}

const STATUS_VIEW: Record<BadgeStatus, { label: string; tone: string }> = {
  Draft: { label: "Nháp", tone: "draft" },
  PendingApproval: { label: "Chờ Admin duyệt", tone: "wait" },
  Active: { label: "Đang dùng", tone: "ok" },
  Retired: { label: "Đã ngừng", tone: "flag" },
};

const STATUS_FILTER: { value: BadgeStatus | ""; label: string }[] = [
  { value: "", label: "Mọi trạng thái" },
  { value: "Draft", label: "Nháp" },
  { value: "PendingApproval", label: "Chờ duyệt" },
  { value: "Active", label: "Đang dùng" },
  { value: "Retired", label: "Đã ngừng" },
];

/** Giống danh sách CriteriaTypes của backend; Moderator tải lại từ API, Admin dùng bản này để hiện nhãn. */
const DEFAULT_CRITERIA: BadgeCriteriaType[] = [
  { code: "StoriesCompleted", name: "Số truyện khác nhau đã đọc xong", minThreshold: 1, maxThreshold: 1000 },
  { code: "StreakDays", name: "Số ngày đọc liên tiếp", minThreshold: 1, maxThreshold: 365 },
  { code: "QuizPerfectRun", name: "Trả lời đúng hết câu hỏi của một truyện", minThreshold: 1, maxThreshold: 1 },
  { code: "WordsCollected", name: "Số từ trong Sổ tay", minThreshold: 1, maxThreshold: 10000 },
  { code: "RoadmapFinished", name: "Hoàn thành lộ trình bố mẹ chọn", minThreshold: 1, maxThreshold: 1 },
];

/** Câu điều kiện ngắn để đọc nhanh trên thẻ. */
function criteriaSentence(type: string, n: number): string {
  switch (type) {
    case "StoriesCompleted": return `Đọc xong ${n} truyện khác nhau`;
    case "StreakDays": return `Đọc ${n} ngày liên tiếp`;
    case "QuizPerfectRun": return "Trả lời đúng hết câu hỏi của một truyện";
    case "WordsCollected": return `Có ${n} từ trong Sổ tay`;
    case "RoadmapFinished": return "Hoàn thành lộ trình bố mẹ chọn";
    default: return `${type} · ngưỡng ${n}`;
  }
}

const ICON_TYPES = "image/png,image/jpeg,image/webp";
const ICON_MAX_BYTES = 10 * 1024 * 1024;

/** Kiểm ảnh trước khi tải, cùng luật với backend (JPG/PNG/WebP, 1 byte–10 MB); null khi ảnh hợp lệ. */
export function badgeIconProblem(file: Pick<File, "type" | "size">): string | null {
  if (!ICON_TYPES.split(",").includes(file.type)) return "Ảnh huy hiệu chỉ nhận JPG, PNG hoặc WebP.";
  if (file.size <= 0 || file.size > ICON_MAX_BYTES) return "Ảnh huy hiệu phải nhỏ hơn 10 MB.";
  return null;
}
const PAGE_SIZE = 12;
const EMPTY_FORM: BadgeWriteRequest = { code: "", name: "", description: "", howToEarn: "", criteriaType: "StoriesCompleted", threshold: 1, displayOrder: 0 };

/** Huy hiệu cho bé: Moderator soạn nháp và gửi duyệt; Admin duyệt, từ chối hoặc ngừng (bé đã nhận thì vẫn giữ). */
export default function BadgeManagement({ role }: { role: Role }) {
  const isMod = role === "Moderator";
  const [status, setStatus] = useState<BadgeStatus | "">(isMod ? "" : "PendingApproval");
  const [criteriaType, setCriteriaType] = useState("");
  const [page, setPage] = useState(1);
  const [list, setList] = useState<PagedResult<BadgeDefinition> | null>(null);
  const [loadError, setLoadError] = useState("");
  const [criteria, setCriteria] = useState<BadgeCriteriaType[]>(DEFAULT_CRITERIA);
  const [focusId, setFocusId] = useState<number | null>(null);
  // icon: ảnh mới chọn trong form (tải lên sau khi lưu); iconUrl: ảnh hiện có của bản nháp đang sửa.
  const [editing, setEditing] = useState<{ id: number | null; form: BadgeWriteRequest; icon: File | null; iconUrl: string | null; iconError: string } | null>(null);
  const [reasonFor, setReasonFor] = useState<{ badge: BadgeDefinition; kind: "reject" | "retire" } | null>(null);
  const [reason, setReason] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const iconFile = editing?.icon ?? null;
  const iconPreview = useMemo(() => (iconFile ? URL.createObjectURL(iconFile) : null), [iconFile]);
  useEffect(() => () => { if (iconPreview) URL.revokeObjectURL(iconPreview); }, [iconPreview]);

  const load = useCallback(async (signal?: AbortSignal) => {
    const svc = isMod ? moderatorBadgeService : adminBadgeService;
    const r = await svc.list({ status, criteriaType, pageIndex: page, pageSize: PAGE_SIZE }, signal);
    if (signal?.aborted) return;
    if (r.success && r.data) { setList(r.data); setLoadError(""); } else setLoadError(r.message);
  }, [isMod, status, criteriaType, page]);

  useEffect(() => {
    const c = new AbortController();
    void load(c.signal);
    return () => c.abort();
  }, [load]);

  useEffect(() => {
    if (!isMod) return;
    void moderatorBadgeService.criteriaTypes().then((r) => { if (r.success && r.data?.length) setCriteria(r.data); });
  }, [isMod]);

  // Mở từ thông báo: ?badgeId= làm nổi huy hiệu đó; xem mọi trạng thái để chắc chắn thấy nó.
  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get("badgeId"));
    if (Number.isSafeInteger(id) && id > 0) { setFocusId(id); setStatus(""); }
  }, []);
  useEffect(() => {
    if (focusId != null) document.getElementById(`badge-${focusId}`)?.scrollIntoView({ block: "center" });
  }, [focusId, list]);

  // Admin duyệt/từ chối xong thì menu "Duyệt huy hiệu" cập nhật số chờ duyệt ngay.
  const { note, busy, run } = useAction(async () => {
    await load();
    if (!isMod) window.dispatchEvent(new Event(ADMIN_TODO_CHANGED));
  });
  const criteriaOf = (code: string) => criteria.find((c) => c.code === code) ?? DEFAULT_CRITERIA.find((c) => c.code === code);

  const save = async () => {
    if (!editing) return;
    const { id, form: values, icon } = editing;
    // Sửa nháp giữ mã cũ; tạo mới thì sinh mã từ tên, trùng (409) thì thử thêm hậu tố số.
    // Có ảnh mới thì tải lên ngay sau khi lưu; ảnh lỗi thì form chuyển sang "sửa" bản vừa tạo để thử lại mà không tạo trùng.
    const ok = await run(async () => {
      let r;
      if (id != null) r = await moderatorBadgeService.update(id, values);
      else {
        r = await moderatorBadgeService.create({ ...values, code: badgeCodeFromName(values.name) });
        for (let attempt = 2; attempt <= 5 && r.status === 409; attempt++)
          r = await moderatorBadgeService.create({ ...values, code: badgeCodeFromName(values.name, attempt) });
      }
      if (!r.success || !icon) return r;
      const savedId = id ?? r.data?.id;
      if (savedId == null) return r;
      if (id == null) setEditing((e) => (e ? { ...e, id: savedId } : e));
      const up = await moderatorBadgeService.uploadIcon(savedId, icon);
      return up.success ? up : { success: false, message: `Đã lưu huy hiệu nhưng chưa tải được ảnh: ${up.message || "thử lại sau."}` };
    }, id == null
      ? (icon ? "Đã tạo huy hiệu nháp. Hãy gửi Admin duyệt." : "Đã tạo huy hiệu nháp. Hãy thêm ảnh rồi gửi Admin duyệt.")
      : "Đã lưu huy hiệu.");
    if (ok) setEditing(null);
  };

  const chooseIcon = (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    const problem = badgeIconProblem(file);
    setEditing((e) => (e ? { ...e, icon: problem ? e.icon : file, iconError: problem ?? "" } : e));
  };

  const act = async (b: BadgeDefinition, a: BadgeAction) => {
    switch (a) {
      case "edit":
        setEditing({ id: b.id, form: { code: b.code, name: b.name, description: b.description, howToEarn: b.howToEarn, criteriaType: b.criteriaType, threshold: b.threshold, displayOrder: b.displayOrder }, icon: null, iconUrl: b.iconUrl ?? null, iconError: "" });
        return;
      case "delete":
        if (await confirmDialog(`Xoá huy hiệu nháp “${b.name}”? Không khôi phục được.`)) await run(() => moderatorBadgeService.remove(b.id), "Đã xoá huy hiệu nháp.");
        return;
      case "submit":
        if (!b.iconUrl && !(await confirmDialog(`Huy hiệu “${b.name}” chưa có ảnh. Vẫn gửi Admin duyệt?`))) return;
        await run(() => moderatorBadgeService.submit(b.id), "Đã gửi huy hiệu chờ Admin duyệt.");
        return;
      case "approve":
        if (await confirmDialog(`Duyệt huy hiệu “${b.name}”? Bé đạt điều kiện sẽ bắt đầu nhận huy hiệu này.`)) await run(() => adminBadgeService.decide(b.id, true), "Đã duyệt huy hiệu.");
        return;
      case "reject":
      case "retire":
        setReason("");
        setReasonFor({ badge: b, kind: a });
        return;
    }
  };

  const submitReason = async () => {
    if (!reasonFor) return;
    const { badge, kind } = reasonFor;
    const ok = kind === "reject"
      ? await run(() => adminBadgeService.decide(badge.id, false, reason.trim()), "Đã từ chối và trả huy hiệu về nháp cho Moderator.")
      : await run(() => adminBadgeService.retire(badge.id, reason.trim() || undefined), "Đã ngừng huy hiệu. Bé đã nhận vẫn giữ.");
    if (ok) setReasonFor(null);
  };

  const form = editing?.form;
  const formCriteria = form ? criteriaOf(form.criteriaType) : undefined;
  const fixedThreshold = formCriteria?.maxThreshold === 1;
  const setForm = (patch: Partial<BadgeWriteRequest>) => setEditing((e) => (e ? { ...e, form: { ...e.form, ...patch } } : e));
  const formValid = !!form && form.name.trim() && form.description.trim() && form.howToEarn.trim()
    && form.threshold >= 1 && form.threshold <= (formCriteria?.maxThreshold ?? 1) && form.displayOrder >= 0 && form.displayOrder <= 1000;

  return (
    <Page title="Huy hiệu cho bé">
      <p className="sub badge-intro">
        {isMod
          ? "Soạn huy hiệu bé nhận khi đạt điều kiện đọc. Huy hiệu chỉ đến với bé sau khi Admin duyệt; Admin từ chối thì huy hiệu quay về nháp kèm lý do để bạn sửa."
          : "Duyệt huy hiệu do kiểm duyệt viên gửi. Huy hiệu đang dùng có thể ngừng, bé đã nhận thì vẫn giữ."}
      </p>
      <Notice note={note} />
      {loadError && <p className="notice err" role="alert">{loadError}</p>}

      <div className="st-filters badge-bar">
        <div className="badge-filter">
          <span className="lbl">Trạng thái</span>
          <Select<BadgeStatus | ""> ariaLabel="Lọc theo trạng thái" value={status} options={STATUS_FILTER} onChange={(v) => { setStatus(v); setPage(1); }} />
        </div>
        <div className="badge-filter wide">
          <span className="lbl">Điều kiện</span>
          <Select<string> ariaLabel="Lọc theo điều kiện nhận huy hiệu" value={criteriaType}
            options={[{ value: "", label: "Mọi điều kiện" }, ...criteria.map((c) => ({ value: c.code, label: c.name }))]}
            onChange={(v) => { setCriteriaType(v); setPage(1); }} />
        </div>
        {isMod && <button type="button" className="btn btn-p badge-new" onClick={() => setEditing({ id: null, form: EMPTY_FORM, icon: null, iconUrl: null, iconError: "" })}><Plus className="ic" />Tạo huy hiệu</button>}
      </div>

      {list && list.items.length === 0 && (
        <div className="empty"><Award className="ic" aria-hidden="true" /><b className="display">Chưa có huy hiệu nào ở mục này</b></div>
      )}

      <div className="badge-grid">
        {list?.items.map((b) => {
          const view = STATUS_VIEW[b.status] ?? { label: b.status, tone: "draft" };
          const actions = badgeActions(role, b.status);
          return (
            <article key={b.id} id={`badge-${b.id}`} className={`badge-card${focusId === b.id ? " focus" : ""}`}>
              <div className="badge-head">
                <div className="badge-icon">{b.iconUrl ? <Image unoptimized width={48} height={48} src={b.iconUrl} alt="" /> : <Award aria-hidden="true" />}</div>
                <div className="badge-title">
                  <b>{b.name}</b>
                </div>
                <span className={`pill ${view.tone}`}>{view.label}</span>
              </div>
              <p className="badge-rule">{criteriaSentence(b.criteriaType, b.threshold)}</p>
              <p className="badge-text">{b.description}</p>
              <p className="badge-text"><span className="badge-k">Cách nhận:</span> {b.howToEarn}</p>
              <small className="badge-meta">
                {`${b.earnedCount} bé đã nhận · Thứ tự ${b.displayOrder}`}
                {b.submittedAt ? ` · Gửi duyệt ${fmt(b.submittedAt)}` : ""}
                {b.retiredAt ? ` · Ngừng ${fmt(b.retiredAt)}` : ""}
              </small>
              {b.status === "Draft" && b.rejectionReason && (
                <div className="notice err badge-reject" role="status"><b>Admin từ chối:</b> {b.rejectionReason}</div>
              )}
              {actions.length > 0 && (
                <div className="row badge-actions">
                  {actions.includes("edit") && <button type="button" className="btn btn-g" disabled={busy} onClick={() => void act(b, "edit")}><PencilLine className="ic" />Sửa</button>}
                  {actions.includes("delete") && <button type="button" className="btn btn-no" disabled={busy} onClick={() => void act(b, "delete")}><Trash2 className="ic" />Xoá</button>}
                  {actions.includes("submit") && <button type="button" className="btn btn-p" disabled={busy} onClick={() => void act(b, "submit")}><Send className="ic" />Gửi duyệt</button>}
                  {actions.includes("approve") && <button type="button" className="btn btn-ok" disabled={busy} onClick={() => void act(b, "approve")}><Check className="ic" />Duyệt</button>}
                  {actions.includes("reject") && <button type="button" className="btn btn-no" disabled={busy} onClick={() => void act(b, "reject")}><X className="ic" />Từ chối</button>}
                  {actions.includes("retire") && <button type="button" className="btn btn-no" disabled={busy} onClick={() => void act(b, "retire")}><Ban className="ic" />Ngừng</button>}
                </div>
              )}
            </article>
          );
        })}
      </div>

      {list && <Pager page={list.pageIndex} totalPages={list.totalPages} hasPrev={list.hasPreviousPage} hasNext={list.hasNextPage} onPage={setPage} />}

      {editing && form && (
        <Dialog title={editing.id == null ? "Tạo huy hiệu" : "Sửa huy hiệu nháp"} onClose={() => setEditing(null)} wide>
          <div className="badge-form">
            <div className="field"><span className="lbl">Ảnh huy hiệu</span>
              <div className="badge-icon-pick">
                <div className="badge-icon">{iconPreview || editing.iconUrl ? <Image unoptimized width={48} height={48} src={iconPreview ?? editing.iconUrl ?? ""} alt="Ảnh huy hiệu đã chọn" /> : <Award aria-hidden="true" />}</div>
                <div className="badge-icon-pick-text">
                  <button type="button" className="btn btn-g" disabled={busy} onClick={() => fileRef.current?.click()}>
                    <ImageUp className="ic" />{iconPreview || editing.iconUrl ? "Đổi ảnh" : "Chọn ảnh"}
                  </button>
                  <small className="hint">{editing.icon ? editing.icon.name : "JPG, PNG hoặc WebP, tối đa 10 MB. Ảnh tải lên khi bấm lưu."}</small>
                  {editing.iconError && <small className="badge-icon-err" role="alert">{editing.iconError}</small>}
                </div>
              </div>
              <input ref={fileRef} type="file" accept={ICON_TYPES} hidden onChange={(e) => chooseIcon(e.target.files?.[0])} />
            </div>
            <label className="field"><span className="lbl">Tên huy hiệu ({form.name.length}/100)</span>
              <input className="inp" value={form.name} maxLength={100} placeholder="VD: Mọt sách nhỏ" onChange={(e) => setForm({ name: e.target.value })} />
            </label>
            <label className="field"><span className="lbl">Mô tả ({form.description.length}/300)</span>
              <textarea className="inp" rows={2} value={form.description} maxLength={300} onChange={(e) => setForm({ description: e.target.value })} />
            </label>
            <label className="field"><span className="lbl">Cách nhận, viết cho bé đọc ({form.howToEarn.length}/300)</span>
              <textarea className="inp" rows={2} value={form.howToEarn} maxLength={300} placeholder="VD: Đọc xong 5 truyện khác nhau nhé!" onChange={(e) => setForm({ howToEarn: e.target.value })} />
            </label>
            <div className="badge-form-row">
              <label className="field"><span className="lbl">Loại điều kiện</span>
                <Select<string> portal ariaLabel="Loại điều kiện" value={form.criteriaType} options={criteria.map((c) => ({ value: c.code, label: c.name }))}
                  onChange={(v) => setForm({ criteriaType: v, threshold: criteriaOf(v)?.maxThreshold === 1 ? 1 : form.threshold })} />
              </label>
              <label className="field"><span className="lbl">Ngưỡng (1–{formCriteria?.maxThreshold ?? 1})</span>
                <input className="inp" type="number" min={1} max={formCriteria?.maxThreshold ?? 1} disabled={fixedThreshold} value={form.threshold}
                  onChange={(e) => setForm({ threshold: Math.trunc(Number(e.target.value)) || 0 })} />
              </label>
              <label className="field"><span className="lbl">Thứ tự hiển thị (0–1000)</span>
                <input className="inp" type="number" min={0} max={1000} value={form.displayOrder} onChange={(e) => setForm({ displayOrder: Math.trunc(Number(e.target.value)) || 0 })} />
              </label>
            </div>
            <p className="badge-rule">Bé nhận khi: {criteriaSentence(form.criteriaType, form.threshold)}</p>
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn btn-g" onClick={() => setEditing(null)}>Huỷ</button>
              <button type="button" className="btn btn-p" disabled={busy || !formValid} onClick={() => void save()}><Check className="ic" />{editing.id == null ? "Tạo nháp" : "Lưu"}</button>
            </div>
          </div>
        </Dialog>
      )}

      {reasonFor && (
        <Dialog title={reasonFor.kind === "reject" ? `Từ chối “${reasonFor.badge.name}”` : `Ngừng “${reasonFor.badge.name}”`} onClose={() => setReasonFor(null)}>
          <p className="sub" style={{ margin: 0 }}>
            {reasonFor.kind === "reject"
              ? "Huy hiệu quay về nháp, kiểm duyệt viên thấy lý do này để sửa."
              : `Bé sẽ không nhận thêm huy hiệu này. ${reasonFor.badge.earnedCount} bé đã nhận vẫn giữ.`}
          </p>
          <ReasonField label={reasonFor.kind === "reject" ? "Lý do từ chối (bắt buộc)" : "Lý do ngừng (không bắt buộc)"} value={reason} onChange={setReason} />
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-g" onClick={() => setReasonFor(null)}>Huỷ</button>
            <button type="button" className="btn btn-no" disabled={busy || (reasonFor.kind === "reject" && !reason.trim())} onClick={() => void submitReason()}>
              {reasonFor.kind === "reject" ? <><X className="ic" />Từ chối</> : <><Ban className="ic" />Ngừng huy hiệu</>}
            </button>
          </div>
        </Dialog>
      )}
    </Page>
  );
}
