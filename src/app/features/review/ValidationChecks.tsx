"use client";
import { CircleCheck, CircleX, TriangleAlert } from "lucide-react";
import type { ValidationResultDto } from "@/app/types/aiStory";
import type { FindingTab } from "@/app/features/staff/CreatorFindingsPanel";

/** Lý do chưa duyệt được do backend trả về bằng tiếng Anh, nối bằng " • ": dịch các câu đã biết, câu lạ giữ nguyên. */
const ISSUE_VI: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Quiz needs at least 3 valid questions/, () => 'Câu hỏi đọc hiểu cần ít nhất 3 câu hợp lệ, có đủ mọi loại câu hỏi và đáp án đúng.'],
  [/^Listening interactions must be confirmed/, () => 'Cần xác nhận các tương tác khi nghe.'],
  [/^Listening interactions must match the plan/, () => 'Các tương tác khi nghe chưa khớp kế hoạch, hãy tạo lại loại bị lỗi thời.'],
  [/^Vocabulary needs at least 5 unique.*(current: (d+))/, (m) => `Từ vựng cần ít nhất 5 từ không trùng và đều xuất hiện trong truyện (hiện có ${m[1]}).`],
  [/^Artifacts must be bound to the current story version/, () => 'Học liệu chưa gắn với bản truyện hiện tại.'],
  [/^READABILITY_POLICY_CHANGED$/, () => 'Tiêu chí độ dễ đọc vừa thay đổi. Hãy tải lại trang rồi kiểm tra lại.'],
  [/^SAFETY_MODERATION_REQUIRED$/, () => 'Truyện đang chờ kiểm duyệt an toàn. Đợi kiểm duyệt viên xử lý xong rồi kiểm tra lại.'],
];
export const viIssues = (text: string) => text.split(' • ').map((s) => { for (const [re, fn] of ISSUE_VI) { const m = s.match(re); if (m) return fn(m); } return s; }).join(' • ');

/** Tên bước kiểm tra trước khi duyệt (backend trả mã) đổi sang tiếng Việt. */
const CHECK_VI: Record<string, string> = {
  story_exists: 'Truyện tồn tại', story_complete: 'Đủ tiêu đề, nội dung, bài học', creator_audience_policy: 'Phù hợp độc giả',
  readability_context_current: 'Tiêu chí độ dễ đọc', readability_valid: 'Độ dễ đọc', safety_passed: 'An toàn',
  profile_decision_resolved: 'Phù hợp hồ sơ bé', vocabulary_valid: 'Từ vựng', quiz_valid: 'Câu hỏi đọc hiểu',
  artifact_bindings_valid: 'Học liệu khớp bản truyện', learning_sources_current: 'Từ vựng và câu hỏi khớp truyện', listening_valid: 'Tương tác khi nghe', listening_reviewed: 'Xác nhận tương tác khi nghe',
  review_complete: 'Hoàn tất duyệt',
};
/** Lý do chi tiết nằm ở danh sách `issues` của backend; ghép theo đầu câu. */
const ISSUE_OF: Record<string, RegExp> = {
  creator_audience_policy: /^Nội dung thuộc nhóm bị chặn/,
  readability_valid: /^Truyện chưa đủ dễ đọc/,
  safety_passed: /^(Điểm an toàn|Truyện có nội dung không an toàn|Truyện chứa từ|SAFETY_MODERATION)/,
  profile_decision_resolved: /^Truyện (có vấn đề an toàn|nên được chỉnh)/,
  vocabulary_valid: /^Từ vựng cần/, quiz_valid: /^Câu hỏi đọc hiểu cần/, artifact_bindings_valid: /^Học liệu chưa gắn/,
  listening_valid: /^Các tương tác khi nghe/,
};
/** Message của các bước này là chỉ số kỹ thuật hoặc mã, không đưa lên giao diện. */
const RAW_MESSAGE = new Set(["readability_valid", "listening_valid", "vocabulary_valid"]);
/** Chưa đạt nhưng chỉ là việc còn phải làm, hiện cảnh báo thay vì lỗi. */
const PENDING = new Set(["listening_reviewed", "review_complete"]);

export function checkRows(v: ValidationResultDto) {
  return v.checks.filter((c) => c.message !== "Không áp dụng").map((c) => {
    const found = ISSUE_OF[c.name] ? v.issues.filter((i) => ISSUE_OF[c.name].test(i)) : [];
    const reason = c.passed ? "" : found.length ? viIssues(found.join(" • ")) : RAW_MESSAGE.has(c.name) ? "" : viIssues(c.message ?? "");
    return { name: c.name, label: CHECK_VI[c.name] ?? "Mục kiểm tra khác", passed: c.passed, warn: !c.passed && PENDING.has(c.name), reason };
  });
}

/** Mỗi bước kiểm tra sửa được ở tab nào. Mục "cần xem lại" không có ở đây vì đếm thẳng từ học liệu nên biết đúng tab. */
const CHECK_TAB: Record<string, FindingTab> = {
  story_complete: "story", creator_audience_policy: "story", readability_context_current: "story", readability_valid: "story",
  safety_passed: "story", profile_decision_resolved: "story",
  vocabulary_valid: "vocabulary", quiz_valid: "quiz", listening_valid: "listening", listening_reviewed: "listening",
};
export type TabProblem = { label: string; tone: "flag" | "wait"; why: string };

/** Nhãn báo phần còn phải xử lý trên từng tab của bước Duyệt; `outdated` là số mục có nhãn "Cần xem lại". */
export function tabProblems(validation: ValidationResultDto | null, outdated: { vocabulary: number; quiz: number }) {
  const failed = (validation ? checkRows(validation) : []).filter((row) => !row.passed);
  const tabs: Partial<Record<FindingTab, TabProblem>> = {};
  for (const tab of ["story", "vocabulary", "quiz", "listening"] as const) {
    const rows = failed.filter((row) => CHECK_TAB[row.name] === tab);
    const count = tab === "vocabulary" || tab === "quiz" ? outdated[tab] : 0;
    if (rows.length === 0 && count === 0) continue;
    const pending = count === 0 && rows.every((row) => row.warn);
    tabs[tab] = {
      label: count > 0 ? `${count} cần xem lại` : pending ? "Chờ xác nhận" : "Chưa đạt",
      tone: pending ? "wait" : "flag",
      why: [
        ...(count > 0 ? ["Có mục không còn khớp với truyện, hãy kiểm lại các mục có nhãn Cần xem lại."] : []),
        ...rows.map((row) => row.reason ? `${row.label}: ${row.reason}` : row.label),
      ].join(" • "),
    };
  }
  return tabs;
}

/** Khung "Kiểm tra nội dung": mỗi mục một dòng có biểu tượng đạt / chưa đạt / cảnh báo, kèm lý do khi chưa đạt. */
export default function ValidationChecks({ validation }: { validation: ValidationResultDto }) {
  const rows = checkRows(validation);
  if (rows.length === 0) return null;
  return (
    <div className="sec">
      <div className="sec-h">Kiểm tra nội dung</div>
      <ul className="vc-list">
        {rows.map((r) => {
          const tone = r.passed ? "ok" : r.warn ? "warn" : "err";
          const Icon = r.passed ? CircleCheck : r.warn ? TriangleAlert : CircleX;
          return (
            <li key={r.name} className={`vc ${tone}`}>
              <Icon className="ic" aria-hidden />
              <span className="vc-t"><b>{r.label}</b>{r.reason && <span className="vc-why">{r.reason}</span>}</span>
              <span className="sr-only">{r.passed ? "Đạt" : r.warn ? "Cần lưu ý" : "Chưa đạt"}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
