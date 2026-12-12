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
const names = (list: string[]) =>
  list.length <= SHOWN ? list.join(", ") : `${list.slice(0, SHOWN).join(", ")} và ${list.length - SHOWN} chủ đề khác`;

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
