"use client";

import { useId, useState } from "react";
import { Ban, BookOpen, Check, ChevronDown, GraduationCap, Heart, ShieldAlert, Tag, TriangleAlert, type LucideIcon } from "lucide-react";
import type { ContentCategory, PolicyRule, SafetyPolicy, SetSafetyPolicyRequest } from "@/app/types/childProfile";
import { CONSENT_ITEMS, groupCategories, type CategoryGroupId } from "@/app/lib/guardian";
import { confirmDialog } from "@/app/lib/confirm";
import { clearAllowed, groupChange, names, type FavoriteConflicts } from "./topicRules";

const RULES: { id: PolicyRule; label: string; chosen: string; doing: string; Icon: LucideIcon }[] = [
  { id: "Allowed", label: "Cho phép", chosen: "Đã cho phép", doing: "Đang cho phép", Icon: Check },
  { id: "Blocked", label: "Chặn", chosen: "Đã chặn", doing: "Đang chặn", Icon: Ban },
];

/** Dữ liệu cũ có mức Restricted (đã bỏ ở đặc tả v31) được coi là Chặn cho an toàn. */
export const normalizeRule = (rule: string): PolicyRule => (rule === "Allowed" ? "Allowed" : "Blocked");

/**
 * Bước 1.4 — danh mục nội dung. Không chọn "Cho phép" cho danh mục nào nghĩa là mọi danh mục không bị chặn đều được phép;
 * chọn ít nhất 1 "Cho phép" thì truyện chỉ nằm trong các danh mục đó.
 */
export function CategoryRules({ cats, rules, onChange, disabled }: {
  cats: ContentCategory[];
  rules: Record<number, PolicyRule | undefined>;
  onChange: (next: Record<number, PolicyRule | undefined>) => void;
  disabled?: boolean;
}) {
  const uid = useId();
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ Genre: true });
  const allowedCount = cats.filter((c) => rules[c.id] === "Allowed").length;
  const blockedCount = cats.filter((c) => rules[c.id] === "Blocked").length;
  // Có ít nhất 1 "Cho phép" thì Backend chỉ cho đọc các chủ đề đã cho phép: chủ đề chưa chọn cũng bị chặn (SafetyPolicyEvaluator).
  const limited = allowedCount > 0;
  const impliedCount = limited ? cats.filter((c) => !rules[c.id]).length : 0;
  const toggle = (id: number, rule: PolicyRule) => onChange({ ...rules, [id]: rules[id] === rule ? undefined : rule });
  // Đặt cả nhóm một quy tắc; nhóm đã có đủ quy tắc đó thì bấm lại để bỏ chọn, phải xác nhận vì dễ bấm nhầm.
  const setGroup = async (items: ContentCategory[], rule: PolicyRule, label: string) => {
    const { next, confirm } = groupChange(rules, items, rule, label);
    if (confirm && !(await confirmDialog(confirm))) return;
    onChange(next);
  };
  const openAll = async () => {
    const { next, confirm } = clearAllowed(cats, rules);
    if (await confirmDialog(confirm)) onChange(next);
  };
  return (
    <div className="cat-rules">
      <div className={`cat-summary${limited ? " is-limited" : ""}`} aria-live="polite">
        <p className="sub">
          {!limited
            ? "Bé được đọc mọi chủ đề, trừ chủ đề bạn bấm Chặn."
            : `Bé chỉ được đọc ${allowedCount} chủ đề đã Cho phép.${impliedCount > 0 ? ` ${impliedCount} chủ đề chưa chọn thì bé không đọc được.` : ""}`}
        </p>
        {(allowedCount > 0 || blockedCount > 0) && (
          <div className="cat-tally">
            {allowedCount > 0 && <span className="cat-pill allow"><Check className="ic" aria-hidden />Cho phép {allowedCount}</span>}
            {blockedCount > 0 && <span className="cat-pill block"><Ban className="ic" aria-hidden />Chặn {blockedCount}</span>}
            {impliedCount > 0 && <span className="cat-pill implied"><Ban className="ic" aria-hidden />Chưa chọn {impliedCount}</span>}
          </div>
        )}
        {limited && !disabled && (
          <div className="cat-open-all">
            <span className="sub">Chỉ muốn chặn vài chủ đề?</span>
            <button type="button" className="btn btn-s" onClick={() => void openAll()}>Bỏ hết Cho phép</button>
          </div>
        )}
      </div>
      {cats.length === 0 && <p className="sub">Chưa tải được danh sách chủ đề.</p>}
      {groupCategories(cats).map((g) => {
        const open = !!openGroups[g.id];
        const allowed = g.items.filter((c) => rules[c.id] === "Allowed").length;
        const blocked = g.items.filter((c) => rules[c.id] === "Blocked").length;
        const implied = limited ? g.items.length - allowed - blocked : 0;
        const titleId = `${uid}-${g.id}-title`;
        const listId = `${uid}-${g.id}-list`;
        // Cho phép cả nhóm "Cảnh báo an toàn" bằng một cú bấm dễ bật nhầm nội dung nhạy cảm; nhóm này chỉ cho cho phép từng chủ đề.
        const canAllowAll = g.id !== "SafetyWarning";
        return (
          <div key={g.id} className={`cat-group${open ? " open" : ""}`} data-group={g.id} role="group" aria-labelledby={titleId}>
            <div className="cat-group-head">
              <button type="button" className="cat-group-toggle" aria-expanded={open} aria-controls={listId} onClick={() => setOpenGroups((s) => ({ ...s, [g.id]: !open }))}>
                <GroupIcon id={g.id} />
                <span className="cat-group-title">
                  <b id={titleId}>{g.label}</b>
                  <small>
                    {g.items.length} chủ đề
                    {allowed > 0 && <> · <span className="t-allow">cho phép {allowed}</span></>}
                    {blocked > 0 && <> · <span className="t-block">chặn {blocked}</span></>}
                    {implied > 0 && <> · <span className="t-block">chưa chọn {implied} (bé không đọc được)</span></>}
                  </small>
                </span>
                <ChevronDown className="ic cat-chevron" aria-hidden />
              </button>
              {!disabled && (
                <div className="cat-bulk">
                  {canAllowAll && (
                    <button type="button" className="cat-bulk-btn allow" aria-pressed={g.items.every((c) => rules[c.id] === "Allowed")} onClick={() => void setGroup(g.items, "Allowed", g.label)}>Cho phép cả nhóm</button>
                  )}
                  <button type="button" className="cat-bulk-btn block" aria-pressed={g.items.every((c) => rules[c.id] === "Blocked")} onClick={() => void setGroup(g.items, "Blocked", g.label)}>Chặn cả nhóm</button>
                </div>
              )}
            </div>
            <div id={listId} className="cat-list" hidden={!open}>
              {g.items.map((c) => {
                const rule = rules[c.id];
                return (
                  <div key={c.id} className={`cat-row${rule === "Allowed" ? " is-allowed" : rule === "Blocked" ? " is-blocked" : limited ? " is-implied" : ""}`}>
                    <span className="cat-name">
                      {c.displayName}
                      {limited && !rule && <small className="cat-state"><Ban className="ic" aria-hidden />Bé không đọc được</small>}
                    </span>
                    <div className="seg cat-seg" role="group" aria-label={`Quy tắc cho ${c.displayName}`}>
                      {RULES.map((r) => {
                        const on = rule === r.id;
                        return (
                          <button key={r.id} type="button" disabled={disabled} className={on ? `on ${r.id === "Allowed" ? "is-allow" : "is-block"}` : ""} aria-pressed={on}
                            title={on ? `${r.doing} ${c.displayName}. Bấm lại để bỏ chọn.` : `${r.label} ${c.displayName}`} onClick={() => toggle(c.id, r.id)}>
                            {on ? <><r.Icon className="ic" aria-hidden />{r.chosen}</> : r.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Báo chủ đề bé thích nhưng không đọc được, tách hai trường hợp: phụ huynh đã bấm Chặn, và chưa chọn trong khi đã có chủ đề Cho phép.
 * Chỉ nhắc, không cản lưu. Không truyền onRemove / onAllow thì không hiện nút tương ứng.
 */
export function FavoriteConflictsNotice({ conflicts, onRemove, onAllow, disabled }: {
  conflicts: FavoriteConflicts;
  onRemove?: (topics: string[]) => void;
  onAllow?: (categoryIds: number[]) => void;
  disabled?: boolean;
}) {
  const { blocked, unchosen, allowable } = conflicts;
  if (blocked.length === 0 && unchosen.length === 0) return null;
  const removeButton = (topics: string[]) => onRemove && (
    <button type="button" className="btn btn-s" disabled={disabled} onClick={() => onRemove(topics)}>Bỏ khỏi sở thích</button>
  );
  return (
    <div className="fav-conflicts" role="status">
      {unchosen.length > 0 && (
        <div className="notice warn" data-inline-notice data-kind="unchosen">
          <TriangleAlert className="ic" aria-hidden />
          <div>
            <p>Bé thích <b>{names(unchosen)}</b> nhưng chưa đọc được, vì phần An toàn đang chỉ cho đọc các chủ đề đã Cho phép.</p>
            {onAllow && allowable.length < unchosen.length && <p>Chủ đề cảnh báo an toàn cần được cho phép từng cái trong danh sách.</p>}
            <div className="fav-conflict-acts">
              {onAllow && allowable.length > 0 && (
                <button type="button" className="btn btn-s" disabled={disabled} onClick={() => onAllow(allowable)}>Cho phép {allowable.length} chủ đề này</button>
              )}
              {removeButton(unchosen)}
            </div>
          </div>
        </div>
      )}
      {blocked.length > 0 && (
        <div className="notice warn" data-inline-notice data-kind="blocked">
          <TriangleAlert className="ic" aria-hidden />
          <div>
            <p>Bé thích <b>{names(blocked)}</b> nhưng phần An toàn đã Chặn. Phần chặn được ưu tiên, nên truyện cho bé sẽ không theo chủ đề này.</p>
            <div className="fav-conflict-acts">{removeButton(blocked)}</div>
          </div>
        </div>
      )}
    </div>
  );
}

const GROUP_ICONS: Record<CategoryGroupId, LucideIcon> = {
  Genre: BookOpen,
  LifeValue: Heart,
  Learning: GraduationCap,
  SafetyWarning: ShieldAlert,
  Other: Tag,
};

/** Biểu tượng tròn màu theo nhóm danh mục, dùng chung cho phần chủ đề yêu thích và chủ đề an toàn. */
export function GroupIcon({ id }: { id: CategoryGroupId }) {
  const Icon = GROUP_ICONS[id];
  return <span className="cat-ic" data-group={id} aria-hidden><Icon className="ic" /></span>;
}

export const rulesToRequest = (cats: ContentCategory[], rules: Record<number, PolicyRule | undefined>) =>
  cats.filter((c) => rules[c.id]).map((c) => ({ contentCategoryId: c.id, rule: rules[c.id] as PolicyRule }));

/**
 * Backend ghi đè mọi trường khi lưu cài đặt an toàn: gửi lại nguyên giá trị đang lưu của các trường
 * giao diện chưa sửa (bé tự sáng tác, trả lời bằng giọng nói, ngưỡng điểm) để không bị về mặc định.
 */
export const keptPolicyFields = (p: SafetyPolicy | null): Partial<SetSafetyPolicyRequest> => ({
  safetyScoreThreshold: p?.safetyScoreThreshold ?? null,
  readabilityScoreThreshold: p?.readabilityScoreThreshold ?? null,
  childCreationEnabled: p?.childCreationEnabled ?? true,
  childCreationMode: p?.childCreationMode || "ReviewFirst",
  voiceAnswersEnabled: p?.voiceAnswersEnabled ?? false,
});

/** Nội dung đồng ý (a)–(d) kèm ô xác nhận. */
export function ConsentBlock({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="consent">
      <b>Trước khi bé dùng Taletale, bạn cần biết:</b>
      <ol>{CONSENT_ITEMS.map((t, i) => <li key={i}>{t}</li>)}</ol>
      <label className="row" style={{ alignItems: "flex-start" }}>
        <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} style={{ marginTop: 3, accentColor: "var(--primary)" }} />
        <span>Tôi đã đọc và đồng ý cho bé sử dụng nền tảng theo các điều trên.</span>
      </label>
    </div>
  );
}
