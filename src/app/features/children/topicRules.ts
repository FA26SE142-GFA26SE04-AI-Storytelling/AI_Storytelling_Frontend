import type { ContentCategory, PolicyRule } from "@/app/types/childProfile";

export type TopicRules = Record<number, PolicyRule | undefined>;

/**
 * Nút "Cho phép/Chặn cả nhóm": nhóm chưa đủ thì đặt cả nhóm; nhóm đã đủ thì bấm lại là bỏ chọn cả nhóm,
 * việc này dễ bấm nhầm nên trả kèm câu hỏi xác nhận.
 */
export function groupChange(rules: TopicRules, items: ContentCategory[], rule: PolicyRule, groupLabel: string): { next: TopicRules; confirm: string | null } {
  const clear = items.every((c) => rules[c.id] === rule);
  const next = { ...rules };
  for (const c of items) next[c.id] = clear ? undefined : rule;
  if (!clear) return { next, confirm: null };
  const n = items.length;
  return {
    next,
    confirm: rule === "Allowed"
      ? `Bỏ chọn "Cho phép" cho cả ${n} chủ đề nhóm ${groupLabel}? Nếu bé vẫn còn chủ đề khác được cho phép, truyện thuộc các chủ đề này sẽ không đọc được.`
      : `Bỏ chặn cả ${n} chủ đề nhóm ${groupLabel}? Truyện thuộc các chủ đề này sẽ không còn bị chặn.`,
  };
}

const SHOWN = 4;
export const names = (list: string[]) =>
  list.length <= SHOWN ? list.join(", ") : `${list.slice(0, SHOWN).join(", ")} và ${list.length - SHOWN} chủ đề khác`;

export interface FavoriteConflicts {
  /** Chủ đề phụ huynh đã bấm Chặn. */
  blocked: string[];
  /** Chủ đề chưa chọn, bé không đọc được vì đã có chủ đề khác được Cho phép. */
  unchosen: string[];
  /** Id các chủ đề chưa chọn được phép Cho phép cùng lúc; nhóm Cảnh báo an toàn phải cho phép từng cái ở danh sách. */
  allowable: number[];
}

export const NO_CONFLICTS: FavoriteConflicts = { blocked: [], unchosen: [], allowable: [] };

/**
 * Chủ đề nằm trong "Bé thích đọc về" nhưng bé không được đọc: bị chặn, hoặc chưa chọn trong khi đã có chủ đề Cho phép
 * (backend chỉ cho đọc các chủ đề đã cho phép). So theo tên hoặc mã, không phân biệt hoa thường, giống backend.
 */
export function favoriteConflicts(cats: ContentCategory[], rules: TopicRules, favorites: string[]): FavoriteConflicts {
  const limited = cats.some((c) => rules[c.id] === "Allowed");
  const key = (text: string) => text.trim().toLowerCase();
  const found: FavoriteConflicts = { blocked: [], unchosen: [], allowable: [] };
  for (const topic of favorites) {
    const same = cats.filter((c) => key(c.displayName) === key(topic) || key(c.code) === key(topic));
    if (same.some((c) => rules[c.id] === "Blocked")) { found.blocked.push(topic); continue; }
    const missing = limited ? same.filter((c) => !rules[c.id]) : [];
    if (missing.length === 0) continue;
    found.unchosen.push(topic);
    for (const c of missing) if (c.group !== "SafetyWarning" && !found.allowable.includes(c.id)) found.allowable.push(c.id);
  }
  return found;
}

export const allowTopics = (rules: TopicRules, ids: number[]): TopicRules =>
  ({ ...rules, ...Object.fromEntries(ids.map((id) => [id, "Allowed" as const])) });

/** Bỏ hết Cho phép, giữ nguyên các chủ đề đã Chặn: bé đọc được mọi chủ đề còn lại, nên câu hỏi nêu cả cảnh báo an toàn sẽ được mở. */
export function clearAllowed(cats: ContentCategory[], rules: TopicRules): { next: TopicRules; confirm: string } {
  const next: TopicRules = {};
  for (const c of cats) if (rules[c.id] === "Blocked") next[c.id] = "Blocked";
  const kept = Object.keys(next).length;
  const warnings = cats.filter((c) => c.group === "SafetyWarning" && !next[c.id]).map((c) => c.displayName);
  return {
    next,
    confirm: `Bỏ hết Cho phép? Bé sẽ đọc được mọi chủ đề${kept ? `, trừ ${kept} chủ đề đã Chặn` : ""}.`
      + (warnings.length ? ` Trong đó có chủ đề cảnh báo an toàn chưa chặn: ${names(warnings)}.` : ""),
  };
}

/** Sau khi lưu: nêu rõ chủ đề nào vừa được cho phép, vừa bị chặn, vừa bỏ chọn. Null khi chủ đề không đổi. */
export function describeTopicChanges(cats: ContentCategory[], before: TopicRules, after: TopicRules): string | null {
  const allowed: string[] = [], blocked: string[] = [], cleared: string[] = [];
  for (const c of cats) {
    const was = before[c.id], now = after[c.id];
    if (was === now) continue;
    if (now === "Allowed") allowed.push(c.displayName);
    else if (now === "Blocked") blocked.push(c.displayName);
    else cleared.push(c.displayName);
  }
  const parts = [
    allowed.length ? `Vừa cho phép: ${names(allowed)}.` : "",
    blocked.length ? `Vừa chặn: ${names(blocked)}.` : "",
    cleared.length ? `Vừa bỏ chọn: ${names(cleared)}.` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(" ") : null;
}
