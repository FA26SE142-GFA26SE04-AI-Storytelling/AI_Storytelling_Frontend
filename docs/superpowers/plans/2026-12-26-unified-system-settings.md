# Gom cài đặt Admin vào trang Cấu hình hệ thống — Kế hoạch Frontend

> **Thực thi:** theo `D:\University\Term9\SEP490\CLAUDE.md`. Làm lần lượt Task 1 → 6, không song song. Sau mỗi Task: người review xem diff và tự chạy lại test. Các bước dùng ô `- [ ]` để theo dõi.

**Goal:** Admin xem, tìm và sửa cả 59 số ở một trang Cấu hình hệ thống, thay cho ba hộp cài đặt rải ở các màn khác.

**Architecture:** Khai báo 7 nhóm mới ở một file dữ liệu, dùng lại nguyên các form con. `PlanSettingsPanel` là form của một nhóm và báo trạng thái sửa dở lên trang. `AdminSystemSettings` ghép nhóm Vận hành (từ API) với 7 nhóm mới, chọn nhóm theo `?group=`. Ba hộp cũ chỉ bị xóa ở Task 5, sau khi mọi nút đã dẫn sang trang mới, nên sau Task nào app cũng chạy được.

**Tech Stack:** Next.js 16, React 19, TypeScript, Vitest (Node, không có jsdom).

**Spec:** `docs/superpowers/specs/2026-12-26-unified-system-settings-design.md`

Mọi đường dẫn tính từ `AI_Storytelling_Frontend/src/`. Mọi lệnh chạy trong thư mục đó.

## Điều kiện trước khi code

- PR Frontend #262 đã merge vào `main`.
- Thư mục Frontend đang ở nhánh `feat/author-payout-summary` và có thay đổi chưa commit của việc khác. Không code việc này trên đó. Cần người dùng cho phép tạo nhánh mới từ `origin/main`, sau khi việc kia đã commit, hoặc dùng worktree riêng.

## Global Constraints

- Chỉ sửa Frontend. Không đổi API, khoảng cho phép, giá trị mặc định, câu giải thích, cách tính.
- 38 số cần `payment.manage`; 21 số cần `system.setting.manage`. Thiếu quyền nào thì không hiện và không gọi API của phần đó.
- Lưu phải đi qua `mergeForSave`: tải bản mới nhất, chỉ ghi đè ô của nhóm đang mở.
- Chữ hiển thị bằng tiếng Việt. Không thêm chữ gợi ý 38 số có lịch sử hay lý do sửa.
- Đọc `AGENTS.md` trước khi code. Import `@/app/...` hoặc `./`; màu và cỡ chữ chỉ dùng biến trong `styles/tokens.css`; component tối đa khoảng 250 dòng; không thêm package.
- Test cũ chỉ được sửa ở các file nêu trong plan. File khác hỏng thì dừng và báo.
- Không commit, push, tạo branch hay worktree khi người dùng chưa yêu cầu.

## Review Focus

1. Đang sửa dở mà bấm lại mục menu "Cấu hình hệ thống": URL mất `?group=`, form phải còn nguyên số (Task 3).
2. Mở link `?group=Event` khi danh sách 21 số còn đang tải: phải chờ, không nhảy sang nhóm khác (Task 3).
3. Quyền được tải lại khi quay lại cửa sổ: không được gọi lại API hay mất số đang sửa (Task 3).
4. Đổi nhóm hoặc bấm Tải lại trong lúc đang lưu: bị khóa (Task 3).
5. API ném lỗi mạng, không chỉ `success: false`: form hiện lỗi và nút Thử lại (Task 2).

## File Structure

| Hành động | Đường dẫn | Trách nhiệm | Task |
|---|---|---|---|
| Create | `app/features/staff/plan-settings/planSettingGroups.tsx` | 7 nhóm, tên ô để tìm, kiểu trạng thái | 1 |
| Create | `app/features/staff/plan-settings/PlanSettingsPanel.tsx` | Form của một nhóm | 2 |
| Create | `app/features/staff/SystemSettingsNav.tsx` | Cột trái hai phần, hàm chọn nhóm | 3 |
| Modify | `app/features/staff/plan-settings/usePlanSettingsDraft.ts` | Thêm `error`, `reload`; sau đó bỏ `open`, `onClose` | 2, 5 |
| Modify | `app/features/staff/AdminSystemSettings.tsx`, `staffPageAccess.ts` | Trang và quyền | 3 |
| Modify | `app/features/staff/AdminCreators.tsx`, `AdminSystem.tsx`, `AuthoringGuideManagement.tsx`, `StaffApp.tsx`, `CreatorStories.tsx`, `AdminCreatorPayouts.tsx`, `admin-statistics/AiCostStatsTab.tsx` | Nút dẫn tới nhóm | 4 |
| Modify | `app/styles/features/staff/AdminSystemSettings.css`, `plan-settings/plan-dialogs.css` | Giao diện; dọn lớp thừa | 2, 3, 5 |
| Delete | Ba hộp, `useSettingsDialog.tsx`, `PlanSettingsTabs.tsx`, hai file test cũ | | 5 |

---

### Task 1: Khai báo bảy nhóm

**Việc này làm gì (nói dễ hiểu):** Lập một danh sách duy nhất ghi 38 số thuộc nhóm nào và tên gì, để trang mới vẽ form và tìm kiếm. Màn hình chưa đổi.

**Files:**
- Create: `app/features/staff/plan-settings/planSettingGroups.tsx`
- Modify: `plan-settings/PlanSettingsTabs.tsx`, `usePlanSettingsDraft.ts`, `PlanAiBudgetSection.tsx`, `PlanCreatorFundSection.tsx`, `PlanFreeSections.tsx`, `PlanQuotaSections.tsx`, `PlanRegenerationSection.tsx`
- Test: `tests/unit/staff/planSettingGroups.test.tsx`

**Interfaces:**
- Consumes: `DraftState`, `SETTINGS_KEYS`, `toDraft` từ `planSettingsDraft.ts`; `foldSearchText`.
- Produces:

```ts
export type PlanTabStatus = "invalid" | "dirty" | null;                 // chuyển từ PlanSettingsTabs
export type DraftChange = <K extends keyof DraftState>(key: K, value: DraftState[K]) => void;
export const STATUS_MARK: Record<Exclude<PlanTabStatus, null>, string>; // tên mới của MARK, giữ nguyên câu chữ

export type PlanSettingGroup = {
  id: string; label: string; icon: LucideIcon; hint: string; roles: readonly string[];
  fields: readonly { key: keyof DraftState; label: string }[];
  render: (draft: DraftState, onChange: DraftChange) => ReactNode;
};
export const PLAN_SETTING_GROUPS: readonly PlanSettingGroup[];
export type PlanGroupMatch = { group: PlanSettingGroup; fields: PlanSettingGroup["fields"] };
export function findPlanGroups(text: string): PlanGroupMatch[];
```

Giá trị của 7 nhóm (`hint` chép nguyên từ tab cũ, ô theo đúng thứ tự):

| `id` / nhãn / icon | `roles` | Ô: `key` → tên |
|---|---|---|
| `free-benefits` / Quyền lợi miễn phí / `Gift` | Phụ huynh | `freeMaxChildProfiles` Số hồ sơ bé tối đa · `freeWritingAssistPerDay` Trợ lý viết mỗi ngày · `freeWeeklyNewLibraryStories` Lượt đọc thư viện mỗi tuần · `freeCanCopyRoadmapTemplates` Cho phép sao chép lộ trình mẫu · `freeReadAloudPerMonth` Đọc to mỗi tháng · `trialAiCredits` Lượt AI dùng thử · `parentMonthlySubmitCredits` Lượt gửi duyệt mỗi tháng của phụ huynh |
| `creator-quota` / Hạn mức sáng tạo / `Gauge` | Nhà sáng tạo, Đối tác | `creatorMonthlyAiCredits` Lượt AI mỗi tháng của nhà sáng tạo · `creatorMonthlySubmitCredits` Lượt gửi duyệt mỗi tháng của nhà sáng tạo · `creatorWritingAssistPerDay` Trợ lý viết mỗi ngày của nhà sáng tạo · ba ô `partner…` tương ứng, đuôi "của đối tác" |
| `author-income` / Thu nhập tác giả / `Coins` | Nhà sáng tạo, Phụ huynh | `readingFundPercent` Quỹ trên Gói Đọc · `creativeFundPercent` Quỹ trên Gói Sáng tạo · `minimumPayoutVnd` Mức chi tối thiểu cho tác giả · `creatorPeriodCloseDay` Ngày chốt kỳ thu nhập hằng tháng · `payoutAccountChangeHoldDays` Số ngày tạm giữ chi trả sau khi Creator đổi thông tin nhận tiền |
| `valid-reads` / Lượt đọc hợp lệ / `BookOpenCheck` | Nhà sáng tạo, Phụ huynh | Lấy `key`, `label` từ `validReadLimitFields` |
| `partner-criteria` / Tiêu chí đối tác / `BadgeCheck` | Nhà sáng tạo, Đối tác | Lấy `key`, `label` từ `partnerCriteriaFields` |
| `ai-cost` / Chi phí AI / `Calculator` | Phụ huynh, Nhà sáng tạo | `aiTokenBudgetPerCredit` Ngân sách token mỗi lượt · `aiInputPricePerMillionTokensVnd` Giá token vào · `aiOutputPricePerMillionTokensVnd` Giá token ra · `aiImageOutputPricePerMillionTokensVnd` Giá ảnh tạo ra · `aiSpeechOutputPricePerMillionTokensVnd` Giá giọng đọc tạo ra · `aiSpeechToTextPricePerMinuteVnd` Giá nghe lại giọng đọc |
| `regeneration` / Sinh lại truyện / `RefreshCcw` | Phụ huynh, Nhà sáng tạo | `outlineRegenerationLimit` Dàn ý (lần) · `contentRegenerationLimit` Nội dung (lần) · `imageRegenerationLimit` Ảnh (số ảnh) · `audioRegenerationLimit` Audio (lần) · `learningRegenerationLimit` Học liệu (lần mỗi phần) |

`findPlanGroups`: chữ rỗng trả `[]`. Khớp `label` nhóm hoặc một `roles` thì trả mọi ô; nếu không, chỉ trả các ô có tên khớp. Nhóm không khớp bị bỏ.

- [x] **Step 1: Viết test**

```tsx
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { findPlanGroups, PLAN_SETTING_GROUPS } from "@/app/features/staff/plan-settings/planSettingGroups";
import { SETTINGS_KEYS, toDraft } from "@/app/features/staff/plan-settings/planSettingsDraft";
import { planSettings } from "@/tests/unit/helpers/planSettings";

describe("PLAN_SETTING_GROUPS", () => {
  it("mỗi số nằm ở đúng một nhóm", () => {
    const keys = PLAN_SETTING_GROUPS.flatMap((g) => g.fields.map((f) => f.key));
    expect(keys).toHaveLength(38);
    expect([...keys].sort()).toEqual([...SETTINGS_KEYS].sort());
  });

  it("đúng thứ tự và số ô", () => {
    expect(PLAN_SETTING_GROUPS.map((g) => [g.id, g.fields.length])).toEqual([
      ["free-benefits", 7], ["creator-quota", 6], ["author-income", 5], ["valid-reads", 4],
      ["partner-criteria", 5], ["ai-cost", 6], ["regeneration", 5],
    ]);
  });

  it.each(PLAN_SETTING_GROUPS.map((g) => [g.id, g] as const))("%s: tên ô để tìm có thật trong form", (_, group) => {
    const html = renderToStaticMarkup(<>{group.render(toDraft(planSettings), () => {})}</>);
    for (const { label } of group.fields) {
      // Hạn mức sáng tạo có hai khối cùng tên ô; tên để tìm thêm đuôi chỉ đối tượng.
      const shown = group.id === "creator-quota" ? label.replace(/ của (nhà sáng tạo|đối tác)$/, "") : label;
      expect(html).toContain(shown);
    }
  });
});

describe("findPlanGroups", () => {
  const found = (text: string) => findPlanGroups(text).map((m) => [m.group.id, m.fields.length]);
  it("tìm không dấu theo tên ô", () => { expect(found("quy tren goi doc")).toEqual([["author-income", 1]]); });
  it("khớp tên nhóm thì liệt kê mọi ô", () => { expect(found("sinh lại truyện")).toEqual([["regeneration", 5]]); });
  it("khớp vai trò thì liệt kê mọi ô", () => {
    expect(found("đối tác")).toEqual([["creator-quota", 6], ["partner-criteria", 5]]);
  });
  it.each(["", "   ", "khong co gi"])("%j không ra nhóm nào", (text) => { expect(findPlanGroups(text)).toEqual([]); });
});
```

Tạo `tests/unit/helpers/planSettings.ts`: `export const planSettings: PlanSettings`, chép bộ giá trị trong `planSettingsTabs.test.tsx`, thêm `payoutAccountChangeHoldDays: 3`, `parentMonthlySubmitCredits: 5` và ba giá media bằng 0.

- [x] **Step 2: Chạy, phải fail** vì chưa có module

Run: `npx vitest run tests/unit/staff/planSettingGroups.test.tsx`

- [x] **Step 3: Viết `planSettingGroups.tsx`** theo Interfaces và bảng trên. `PlanSettingsTabs.tsx` và `usePlanSettingsDraft.ts` import kiểu và `STATUS_MARK` từ đây.

- [x] **Step 4: Đổi nơi import** của năm form con: `DraftState` và ba hằng `MAX_…` lấy từ `./planSettingsDraft`, không từ `PlanSettingsDialog`.

- [x] **Step 5: Chạy test mới và test cũ**

Run: `npx vitest run tests/unit/staff/planSettingGroups.test.tsx tests/unit/staff/planSettingsTabs.test.tsx tests/unit/staff/creatorSettingsDialog.test.tsx tests/unit/staff/adminPlansLibraryLimit.test.tsx`
Expected: tất cả pass; ba file cũ không sửa.

---

### Task 2: Form của một nhóm

**Việc này làm gì (nói dễ hiểu):** Làm khung form dùng cho cả 7 nhóm: tải số, sửa, báo lỗi, lưu. Task này chưa gắn form vào trang.

**Files:**
- Create: `app/features/staff/plan-settings/PlanSettingsPanel.tsx`
- Modify: `plan-settings/usePlanSettingsDraft.ts`, `app/styles/features/staff/AdminSystemSettings.css`
- Test: `tests/unit/staff/planSettingsPanel.test.tsx`

**Interfaces:**
- Consumes: `PlanSettingGroup`, `PlanTabStatus` (Task 1).
- Produces:

```ts
// usePlanSettingsDraft: open mặc định true, onClose tùy chọn (chỉ để ba hộp cũ chạy tới Task 5)
usePlanSettingsDraft({ open = true, onClose, fields, savedMessage })
  // thêm vào kết quả: error: string | null; reload: () => void

// PlanSettingsPanel.tsx
export type PanelState = { groupId: string | null; status: PlanTabStatus; dirty: boolean; saving: boolean };
export const IDLE_PANEL: PanelState; // { groupId: null, status: null, dirty: false, saving: false }
export default function PlanSettingsPanel(props: {
  group: PlanSettingGroup; hidden?: boolean; onState: (state: PanelState) => void;
}): ReactNode;
```

Hành vi:
- Tải lỗi: có `onClose` thì như cũ (toast rồi đóng); không có thì đặt `error`, không toast. `reload()` xóa `error` và nháp rồi tải lại.
- Panel báo `onState` mỗi khi `status`, `dirty` hoặc `saving` đổi. Một effect riêng báo `IDLE_PANEL` khi rời cây, để không chớp về trạng thái rảnh ở mỗi lần đổi.
- Khung `<section className="sys-panel" hidden={hidden}>`: `h3.display` nhãn nhóm, `p.ps-hint`, rồi một trong ba: "Đang tải cài đặt..."; câu lỗi `role="alert"` kèm nút "Thử lại"; form.
- Cuối form: `Cập nhật lần cuối (gói, tác giả và AI): …` và nút "Lưu thay đổi" (chỉ khi `isDirty && isValid`; đang lưu thì khóa và ghi "Đang lưu...").
- Toast: `Đã lưu ${group.label}.`
- Không dùng `.cp-dialog-body` vì lớp này giới hạn chiều cao của popup. Thêm `.sys-panel-form { display: flex; flex-direction: column; gap: 14px; padding: 14px 0 12px; }`.

- [x] **Step 1: Viết test** bằng `createHost` của `tests/unit/helpers/hookHost.ts`

```tsx
import type { FormEvent } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHost } from "@/tests/unit/helpers/hookHost";
import { planSettings } from "@/tests/unit/helpers/planSettings";
import type { PlanSettings } from "@/app/types/planSettings";

const env = vi.hoisted(() => ({ settings: vi.fn(), updateSettings: vi.fn(), confirm: vi.fn(), toast: vi.fn(), onState: vi.fn() }));
vi.mock("react", async (original) => ({
  ...await original<typeof import("react")>(),
  ...(await import("@/tests/unit/helpers/hookHost")).hooks,
}));
vi.mock("@/app/services/paymentService", () => ({ adminPaymentService: { settings: env.settings, updateSettings: env.updateSettings } }));
vi.mock("@/app/lib/confirm", () => ({ confirmDialog: env.confirm }));
vi.mock("@/app/lib/toast", () => ({ showToast: env.toast }));

const { default: PlanSettingsPanel } = await import("@/app/features/staff/plan-settings/PlanSettingsPanel");
const { PLAN_SETTING_GROUPS } = await import("@/app/features/staff/plan-settings/planSettingGroups");

let host: ReturnType<typeof createHost>;
async function open(id: string, data: PlanSettings = planSettings) {
  env.settings.mockResolvedValue({ success: true, data });
  const group = PLAN_SETTING_GROUPS.find((g) => g.id === id)!;
  host = createHost(() => <PlanSettingsPanel group={group} onState={env.onState} />);
  await host.settle();
}
/** Ô nhập đứng ngay sau nhãn; nhãn so khớp phần đầu vì form ghi kèm khoảng cho phép. */
function field(label: string) {
  const nodes = host.nodes();
  const at = nodes.findIndex((n) => n.props.className === "lbl" && String(n.props.children).startsWith(label));
  return at < 0 ? undefined
    : nodes.slice(at).find((n) => n.type === "input")?.props as { value: unknown; onChange: (e: { target: { value: string } }) => void };
}
async function type(label: string, value: string) { field(label)!.onChange({ target: { value } }); await host.settle(); }
async function submit() {
  const form = host.find((t) => t === "form") as { onSubmit: (e: FormEvent) => Promise<void> };
  await form.onSubmit({ preventDefault() {} } as FormEvent);
  await host.settle();
}

beforeEach(() => {
  env.confirm.mockResolvedValue(true);
  env.updateSettings.mockImplementation(async (body: object) => ({ success: true, data: { ...planSettings, ...body } }));
});
afterEach(() => { host.unmount(); vi.resetAllMocks(); });

describe("tải", () => {
  it.each([
    ["trả lỗi", () => env.settings.mockResolvedValueOnce({ success: false, data: null, message: "Lỗi máy chủ" }), "Lỗi máy chủ"],
    ["ném lỗi mạng", () => env.settings.mockRejectedValueOnce(new Error("Mất mạng")), "Mất mạng"],
  ])("%s: hiện lỗi, bấm Thử lại thì tải được", async (_, fail, message) => {
    fail();
    await open("valid-reads");
    expect(host.text()).toContain(message);
    expect(host.find((t) => t === "form")).toBeUndefined();
    host.button("Thử lại")!.onClick();
    await host.settle(); // dựng lại rồi gọi API
    await host.settle(); // nhận dữ liệu
    expect(field("Số lượt mỗi trẻ / ngày")?.value).toBe(10);
  });
});

describe("lưu", () => {
  it("chỉ ghi đè ô của nhóm, giữ giá trị mới của nhóm khác", async () => {
    await open("author-income");
    expect(host.button("Lưu thay đổi")).toBeUndefined();
    await type("Mức chi tối thiểu cho tác giả", "50000");
    env.settings.mockResolvedValueOnce({ success: true, data: { ...planSettings, freeMaxChildProfiles: 9 } });
    await submit();
    expect(env.updateSettings).toHaveBeenCalledWith(expect.objectContaining({ minimumPayoutVnd: 50000, freeMaxChildProfiles: 9 }));
    expect(env.toast).toHaveBeenCalledWith("Đã lưu Thu nhập tác giả.", "ok");
    expect(env.onState).toHaveBeenLastCalledWith({ groupId: "author-income", status: null, dirty: false, saving: false });
  });

  it("gửi đủ 38 số", async () => {
    await open("free-benefits");
    await type("Lượt AI dùng thử", "25");
    await submit();
    const { updatedAt: _updatedAt, ...rest } = planSettings;
    expect(env.updateSettings).toHaveBeenCalledWith({ ...rest, trialAiCredits: 25 });
  });

  it("không tải lại được bản mới nhất thì không lưu, giữ số đang sửa", async () => {
    await open("valid-reads");
    await type("Số lượt mỗi trẻ / ngày", "7");
    env.settings.mockResolvedValueOnce({ success: false, data: null });
    await submit();
    expect(env.updateSettings).not.toHaveBeenCalled();
    expect(env.toast).toHaveBeenCalledWith("Không tải được cài đặt mới nhất, chưa lưu.", "err");
    expect(String(field("Số lượt mỗi trẻ / ngày")?.value)).toBe("7");
  });

  it("từ chối xác nhận thì không lưu", async () => {
    env.confirm.mockResolvedValue(false);
    await open("valid-reads");
    await type("Số lượt mỗi trẻ / ngày", "7");
    await submit();
    expect(env.updateSettings).not.toHaveBeenCalled();
  });

  it.each([
    ["partner-criteria", "Số ngày tính", "29"], ["partner-criteria", "Số truyện bị gỡ vì vi phạm tối đa", "51"],
    ["valid-reads", "Số lượt mỗi truyện / trẻ / ngày", "0"], ["valid-reads", "Số lượt mỗi truyện / trẻ / ngày", "11"],
    ["author-income", "Số ngày tạm giữ chi trả", "31"], ["free-benefits", "Số hồ sơ bé tối đa", "0"],
    ["ai-cost", "Giá token ra", "62500.123"], ["regeneration", "Dàn ý (lần)", "99"],
  ])("%s / %s = %s: báo ô sai, không có nút Lưu", async (id, label, value) => {
    await open(id);
    await type(label, value);
    expect(env.onState).toHaveBeenLastCalledWith({ groupId: id, status: "invalid", dirty: true, saving: false });
    expect(host.button("Lưu thay đổi")).toBeUndefined();
    await submit();
    expect(env.updateSettings).not.toHaveBeenCalled();
  });
});

describe("Backend cũ thiếu trường", () => {
  it("dùng mặc định cho tiêu chí đối tác và học liệu", async () => {
    const { partnerWindowDays: _days, learningRegenerationLimit: _learning, ...legacy } = planSettings;
    await open("partner-criteria", legacy as PlanSettings);
    expect(field("Số ngày tính")?.value).toBe(90);
    host.unmount();
    await open("regeneration", legacy as PlanSettings);
    expect(field("Học liệu (lần mỗi phần)")?.value).toBe(3);
  });

  it("ẩn ba giá media", async () => {
    const { aiImageOutputPricePerMillionTokensVnd: _image, aiSpeechOutputPricePerMillionTokensVnd: _speech,
      aiSpeechToTextPricePerMinuteVnd: _listen, ...legacy } = planSettings;
    await open("ai-cost", legacy as PlanSettings);
    expect(field("Giá token ra")).toBeDefined();
    expect(field("Giá ảnh tạo ra")).toBeUndefined();
  });
});

it("rời cây thì báo không còn sửa dở", async () => {
  await open("valid-reads");
  await type("Số lượt mỗi trẻ / ngày", "7");
  host.unmount();
  expect(env.onState).toHaveBeenLastCalledWith({ groupId: null, status: null, dirty: false, saving: false });
});
```

- [x] **Step 2: Chạy, phải fail** vì chưa có `PlanSettingsPanel`

Run: `npx vitest run tests/unit/staff/planSettingsPanel.test.tsx`

- [x] **Step 3: Sửa `usePlanSettingsDraft`, viết `PlanSettingsPanel`, thêm CSS** theo Interfaces và Hành vi.

- [x] **Step 4: Chạy test**

Run: `npx vitest run tests/unit/staff/planSettingsPanel.test.tsx tests/unit/staff/planSettingsTabs.test.tsx tests/unit/staff/creatorSettingsDialog.test.tsx`
Expected: tất cả pass; hai file cũ không sửa.

---

### Task 3: Trang Cấu hình hệ thống

**Việc này làm gì (nói dễ hiểu):** Ghép 7 nhóm vào cột trái, tìm được cả hai phần, mở theo đường dẫn, và hỏi lại khi sắp mất số đang sửa.

**Files:**
- Create: `app/features/staff/SystemSettingsNav.tsx`
- Modify: `app/features/staff/AdminSystemSettings.tsx`, `staffPageAccess.ts`, `app/styles/features/staff/AdminSystemSettings.css`
- Test: `tests/unit/staff/systemSettingsPage.test.tsx` (mới); sửa `adminSystemSettings.test.tsx`, `staffPageAccess.test.ts`

**Interfaces:**
- Consumes: `PLAN_SETTING_GROUPS`, `findPlanGroups`, `STATUS_MARK` (Task 1); `PlanSettingsPanel`, `PanelState`, `IDLE_PANEL` (Task 2).
- Produces:

```ts
// SystemSettingsNav.tsx
export type NavGroup = { id: string; label: string; icon: LucideIcon; count: number; mark?: PlanTabStatus };
export type NavSection = { label: string; groups: NavGroup[] };
export function SystemSettingsNav(props: {
  sections: NavSection[]; active: string | null; disabled?: boolean; onPick: (id: string) => void;
}): ReactNode;
/** operational = null: danh sách 21 số đang tải. Trả null: còn phải chờ, hoặc không có nhóm nào. */
export function resolveGroup(wanted: string | null, operational: string[] | null, plan: string[]): string | null;
```

`resolveGroup`:
1. `wanted` có trong `plan` hoặc `operational`: trả `wanted`.
2. Ngược lại, `operational === null`: trả `null`.
3. Còn lại: phần tử đầu của `[...operational, ...plan]`, không có thì `null`.

`SystemSettingsNav` thay `SettingGroupNav` (xóa hàm cũ; `GROUP_ICON` vẫn ở trang). Phần rỗng thì bỏ cả tiêu đề. Dấu trạng thái: `span.ps-tab-dot` với `role="img"` và câu trong `STATUS_MARK`.

Quy tắc của trang:
- `canOperate`, `canPlan`: `useAccessLookup()(code).state !== "Hidden"`. Chưa `useAccessReady()` thì chỉ hiện "Đang tải cấu hình…", không gọi API.
- Effect tải 21 số phụ thuộc boolean `canOperate` và `ready`, không phụ thuộc hàm `lookup` (hàm này đổi mỗi lần tải lại quyền).
- Danh sách nhóm Vận hành truyền vào `resolveGroup`: `null` khi đang tải; `[]` khi không có quyền hoặc tải lỗi. Đổi lần tải ném lỗi mạng thành thông báo lỗi, không để promise rơi.
- `busyId = panel.dirty || panel.saving ? panel.groupId : null`; `active = busyId ?? resolveGroup(...)`. Khi `busyId` khác `?group=` trên URL thì ghi lại URL. Nhờ vậy URL mất tham số vẫn không gỡ form đang sửa.
- `pick(id)`: `id === active` thì chỉ xóa ô tìm. Nếu `panel.dirty`, hỏi `LEAVE_MESSAGE`; từ chối thì dừng. Đồng ý: `setPanel(IDLE_PANEL)`, xóa ô tìm, `setQuery({ group: id })`.
- `useUnsavedGuard(panel.dirty, LEAVE_MESSAGE)`, với `LEAVE_MESSAGE = "Bỏ các thay đổi chưa lưu? Các số bạn vừa sửa trong nhóm này sẽ mất."`
- Tải lại: nhóm mới đang mở thì hỏi nếu sửa dở, rồi tăng `version`; panel có `key={`${active}:${version}`}`. Nhóm Vận hành đang mở, hoặc 21 số chưa tải được, thì gọi lại API danh sách.
- `panel.saving`: khóa cột nhóm và nút Tải lại.
- Đang tìm: panel nhận `hidden`, không gỡ khỏi cây. Hiện kết quả 21 số như cũ, rồi mỗi nhóm của `findPlanGroups` là một `section.sys-panel` gồm tên nhóm, danh sách tên ô và nút "Mở nhóm" (`aria-label="Mở nhóm <nhãn>"`). Không có quyền phần nào thì không tìm phần đó.

- [x] **Step 1: Viết test trang**

```tsx
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHost } from "@/tests/unit/helpers/hookHost";
import { planSettings } from "@/tests/unit/helpers/planSettings";

const env = vi.hoisted(() => ({
  list: vi.fn(), settings: vi.fn(), updateSettings: vi.fn(), confirm: vi.fn(),
  granted: new Set<string>(), ready: true, group: null as string | null, dirty: false,
}));
vi.mock("react", async (original) => ({
  ...await original<typeof import("react")>(),
  ...(await import("@/tests/unit/helpers/hookHost")).hooks,
  useMemo: (fn: () => unknown) => fn(),
}));
vi.mock("@/app/lib/urlQuery", () => ({
  useUrlQuery: () => [
    new URLSearchParams(env.group ? { group: env.group } : {}),
    (patch: { group: string | null }) => { env.group = patch.group; },
  ],
}));
vi.mock("@/app/lib/leaveGuard", () => ({ useUnsavedGuard: (dirty: boolean) => { env.dirty = dirty; } }));
vi.mock("@/app/lib/confirm", () => ({ confirmDialog: env.confirm }));
vi.mock("@/app/lib/toast", () => ({ showToast: vi.fn() }));
vi.mock("@/app/features/staff/staffAccess", () => ({
  useAccessReady: () => env.ready,
  // Hàm mới ở mỗi lần dựng, giống lúc quyền được tải lại.
  useAccessLookup: () => (code: string) => ({ state: env.granted.has(code) ? "Allowed" : "Hidden", reason: null }),
}));
vi.mock("@/app/services/systemSettingService", () => ({ systemSettingService: { list: env.list, update: vi.fn(), history: vi.fn() } }));
vi.mock("@/app/services/paymentService", () => ({ adminPaymentService: { settings: env.settings, updateSettings: env.updateSettings } }));

const { default: AdminSystemSettings } = await import("@/app/features/staff/AdminSystemSettings");

const setting = (group: string, groupLabel: string, name: string) => ({
  key: `${group}_X`, group, groupLabel, name, description: "Mô tả.", usedFor: "Việc", affectedRoles: [], dataType: "Integer", unit: "giờ",
  value: 2, defaultValue: 2, min: 1, max: 24, version: 1, historyCount: 1, updatedAt: "2026-12-25T01:00:00Z", updatedByName: null,
});
const ITEMS = [setting("Moderation", "Hàng đợi kiểm duyệt", "Thời gian giữ mục đã nhận"), setting("Event", "Sự kiện", "Hạn khiếu nại sự kiện")];
const OPERATE = "system.setting.manage", PAY = "payment.manage";

let host: ReturnType<typeof createHost>;
async function open(...codes: string[]) {
  env.granted = new Set(codes);
  host = createHost(() => <AdminSystemSettings />);
  await settle();
}
/** Hai nhịp: nhịp đầu dựng nhóm mới và gọi API, nhịp sau nhận dữ liệu. */
const settle = async () => { await host.settle(); await host.settle(); };
const nav = (label: string) => host.nodes().find((n) => n.type === "button" && n.props["aria-pressed"] !== undefined
  && [n.props.children].flat(9).some((c) => (c as { props?: { children?: unknown } } | null)?.props?.children === label))
  ?.props as { disabled?: boolean; onClick: () => void } | undefined;
const pick = async (label: string) => { nav(label)!.onClick(); await settle(); };
const child = () => {
  const nodes = host.nodes();
  const at = nodes.findIndex((n) => String(n.props.children).startsWith("Số lượt mỗi trẻ / ngày"));
  return at < 0 ? undefined : nodes.slice(at).find((n) => n.type === "input")?.props as
    { value: unknown; onChange: (e: { target: { value: string } }) => void };
};
const edit = async () => { child()!.onChange({ target: { value: "7" } }); await settle(); };
const search = async (value: string) => { host.input("Tìm cấu hình")!.onChange({ target: { value } }); await settle(); };

beforeEach(() => {
  Object.assign(env, { ready: true, group: null, dirty: false });
  env.list.mockResolvedValue({ success: true, data: ITEMS });
  env.settings.mockResolvedValue({ success: true, data: planSettings });
  env.confirm.mockResolvedValue(true);
});
afterEach(() => { host.unmount(); vi.resetAllMocks(); });

describe("quyền", () => {
  it("đủ hai quyền: thấy cả hai phần, mở nhóm Vận hành đầu tiên", async () => {
    await open(OPERATE, PAY);
    for (const text of ["Vận hành", "Gói, tác giả và AI", "Thời gian giữ mục đã nhận"]) expect(host.text()).toContain(text);
    expect(env.settings).not.toHaveBeenCalled();
  });
  it("chỉ cấu hình hệ thống: không có 7 nhóm mới, kể cả khi gõ link", async () => {
    env.group = "author-income";
    await open(OPERATE);
    expect(host.text()).not.toContain("Thu nhập tác giả");
    expect(host.text()).toContain("Thời gian giữ mục đã nhận");
    expect(env.settings).not.toHaveBeenCalled();
  });
  it("chỉ thanh toán: không gọi API 21 số, mở nhóm mới đầu tiên", async () => {
    await open(PAY);
    expect(env.list).not.toHaveBeenCalled();
    expect(host.text()).not.toContain("Vận hành");
    expect(host.text()).toContain("Số hồ sơ bé tối đa");
  });
  it("chưa tải xong quyền thì chưa gọi API nào", async () => {
    env.ready = false;
    await open(OPERATE, PAY);
    expect(env.list).not.toHaveBeenCalled();
    expect(env.settings).not.toHaveBeenCalled();
  });
});

describe("chọn nhóm", () => {
  it.each([["valid-reads", "Số lượt mỗi trẻ / ngày"], ["Event", "Hạn khiếu nại sự kiện"], ["la-lung", "Thời gian giữ mục đã nhận"]])(
    "?group=%s", async (group, text) => {
      env.group = group;
      await open(OPERATE, PAY);
      expect(host.text()).toContain(text);
    });
  it("link tới nhóm Vận hành thì chờ danh sách, không mở nhóm khác", async () => {
    env.group = "Event";
    let done!: (value: unknown) => void;
    env.list.mockReturnValue(new Promise((resolve) => { done = resolve; }));
    await open(OPERATE, PAY);
    expect(env.settings).not.toHaveBeenCalled();
    done({ success: true, data: ITEMS });
    await settle();
    expect(host.text()).toContain("Hạn khiếu nại sự kiện");
  });
  it("API 21 số lỗi thì báo lỗi, nhóm mới vẫn mở được", async () => {
    env.list.mockResolvedValue({ success: false, data: null, message: "Lỗi máy chủ" });
    await open(OPERATE, PAY);
    expect(host.text()).toContain("Lỗi máy chủ");
    await pick("Lượt đọc hợp lệ");
    expect(child()?.value).toBe(10);
  });
  it("API 38 số lỗi thì nhóm Vận hành vẫn mở được", async () => {
    env.group = "valid-reads";
    env.settings.mockResolvedValue({ success: false, data: null, message: "Lỗi thanh toán" });
    await open(OPERATE, PAY);
    expect(host.text()).toContain("Lỗi thanh toán");
    await pick("Sự kiện");
    expect(host.text()).toContain("Hạn khiếu nại sự kiện");
  });
});

describe("đang sửa dở", () => {
  beforeEach(async () => { env.group = "valid-reads"; await open(OPERATE, PAY); await edit(); });

  it("đăng ký hỏi khi rời trang", () => { expect(env.dirty).toBe(true); });
  it("đổi nhóm mà từ chối thì ở lại, còn nguyên số", async () => {
    env.confirm.mockResolvedValue(false);
    await pick("Sự kiện");
    expect(env.group).toBe("valid-reads");
    expect(String(child()?.value)).toBe("7");
  });
  it("đồng ý thì sang nhóm mới", async () => {
    await pick("Sự kiện");
    expect(env.group).toBe("Event");
    expect(env.dirty).toBe(false);
    expect(host.text()).toContain("Hạn khiếu nại sự kiện");
  });
  it("bấm lại nhóm đang mở thì không hỏi", async () => {
    await pick("Lượt đọc hợp lệ");
    expect(env.confirm).not.toHaveBeenCalled();
    expect(String(child()?.value)).toBe("7");
  });
  it("tìm rồi xóa ô tìm thì còn nguyên số", async () => {
    await search("quy tren goi doc");
    await search("");
    expect(String(child()?.value)).toBe("7");
    expect(env.settings).toHaveBeenCalledTimes(1);
  });
  it("URL mất group (bấm lại menu) thì form còn nguyên và URL được ghi lại", async () => {
    env.group = null;
    await settle();
    expect(String(child()?.value)).toBe("7");
    expect(env.group).toBe("valid-reads");
  });
  it("quyền tải lại thì không gọi lại API", async () => {
    await settle();
    expect(env.list).toHaveBeenCalledTimes(1);
    expect(env.settings).toHaveBeenCalledTimes(1);
  });
  it("Tải lại: từ chối thì giữ số, đồng ý thì lấy số từ máy chủ", async () => {
    env.confirm.mockResolvedValueOnce(false);
    host.button("Tải lại")!.onClick();
    await settle();
    expect(String(child()?.value)).toBe("7");
    host.button("Tải lại")!.onClick();
    await settle();
    expect(child()?.value).toBe(10);
  });
  it("đang lưu thì khóa đổi nhóm và Tải lại", async () => {
    env.updateSettings.mockReturnValue(new Promise(() => {}));
    const form = host.find((t) => t === "form") as { onSubmit: (e: object) => Promise<void> };
    void form.onSubmit({ preventDefault() {} });
    await settle();
    expect(nav("Sự kiện")?.disabled).toBe(true);
    expect(host.button("Tải lại")?.disabled).toBe(true);
  });
});

describe("tìm kiếm", () => {
  it("ra ô của nhóm mới, bấm Mở nhóm thì mở đúng nhóm", async () => {
    await open(OPERATE, PAY);
    await search("quy tren goi doc");
    expect(host.text()).toContain("Quỹ trên Gói Đọc");
    host.button("Mở nhóm Thu nhập tác giả")!.onClick();
    await settle();
    expect(env.group).toBe("author-income");
    expect(host.text()).toContain("Mức chi tối thiểu cho tác giả");
  });
  it("ra 21 số như cũ", async () => {
    await open(OPERATE, PAY);
    await search("khieu nai");
    expect(host.text()).toContain("Hạn khiếu nại sự kiện");
    expect(host.text()).not.toContain("Thời gian giữ mục đã nhận");
  });
  it("không có quyền thanh toán thì không ra nhóm mới", async () => {
    await open(OPERATE);
    await search("quy tren goi doc");
    expect(host.text()).toContain("Không có cấu hình nào khớp");
  });
});
```

Nếu `createHost` thiếu một hook mà component con cần, thêm mock ngay trong file test này; không sửa `hookHost.ts`.

- [x] **Step 2: Sửa test cũ**

- `adminSystemSettings.test.tsx`, khối `SettingGroupNav`: đổi sang `SystemSettingsNav`, giữ ý hai ca (đếm và đánh dấu nhóm đang mở; icon riêng của Story và Subscription). Để kiểm icon, export `operationalNav(items: SystemSetting[]): NavGroup[]` từ `AdminSystemSettings.tsx`. Thêm ca: phần không có nhóm thì không có tiêu đề; `mark: "dirty"` hiện "có thay đổi chưa lưu".
- Cùng file, ca `opens only with system.setting.manage`: đổi tên thành `opens with either settings permission`; thêm `new Set(["payment.manage"])` → `true`; giữ `permission.manage` → `false`.

- [x] **Step 3: Chạy, phải fail**

Run: `npx vitest run tests/unit/staff/systemSettingsPage.test.tsx tests/unit/staff/adminSystemSettings.test.tsx`

- [x] **Step 4: Viết code** theo Interfaces và quy tắc trên. `staffPageAccess.ts`: `'system-settings': [['system.setting.manage', 'payment.manage']]`.

- [x] **Step 5: CSS** trong `AdminSystemSettings.css`

- `.sys-nav-title`: chữ `--fs-xs`, đậm, màu `--muted`, cách trên 10px.
- `.sys-nav .ps-tab-dot { flex: none; }` vì `.sys-nav span { flex: 1; }` đang kéo giãn mọi `span`.
- `.sys-nav button:disabled`: mờ và `cursor: default`.
- `.sys-found`: danh sách tên ô trong kết quả tìm.
- Trong `@media (max-width: 1100px)`: `.sys-nav-title` ẩn khỏi mắt theo cách của `.sr-only`, để trình đọc màn hình vẫn đọc; các nhóm của hai phần nằm chung một hàng cuộn ngang.

- [x] **Step 6: Chạy test**

Run: `npx vitest run tests/unit/staff`
Expected: tất cả pass.

---

### Task 4: Các nút ở trang cũ dẫn sang trang mới

**Việc này làm gì (nói dễ hiểu):** Bốn nơi đang mở hộp cài đặt sẽ chuyển thẳng tới đúng nhóm trong trang mới.

**Files:**
- Modify: các file của Task 4 trong bảng File Structure
- Test: `tests/unit/staff/settingsEntryPoints.test.tsx`, `aiCostStatsTab.test.tsx`

**Interfaces:**
- `AdminCreators`, `AdminPlans` nhận `({ go }: { go?: GoTo } = {})`, theo mẫu `AdminStatistics`. `AuthoringGuideManagement` nhận `({ go, role }: { go?: GoTo; role?: StaffRole } = {})`.
- `CreatorPageProps` (trong `CreatorStories.tsx`) thêm `role?: StaffRole`; `StaffApp` truyền `role={role}` cho `View`. Không dùng `useAuth` trong `AuthoringGuideManagement`, vì hook này ném lỗi khi test dựng màn không có provider.

| Nút | Gọi |
|---|---|
| `AdminCreators` "Cài đặt nhà sáng tạo" | `go?.("system-settings", null, { group: "author-income" })` |
| `AdminPlans` "Cài đặt gói" | `… { group: "free-benefits" }` |
| `AuthoringGuideManagement` "Cài đặt tạo truyện AI" | `if (await discardEdits()) go?.(… { group: "regeneration" })`; chỉ hiện khi `role === 'Administrator'` và có `payment.manage` |
| `AiCostStatsTab` hai nút | `props.go?.(… { group: "ai-cost" })` |

Bỏ state `open` và thẻ hộp ở cả bốn nơi. `AiCostStatsTab` không còn `result.retry()` vì quay lại trang thì tự tải lại.

Trang Gói dịch vụ cần `payment.manage` mới vào được nên nút ở đó không kiểm thêm quyền.

`AdminCreatorPayouts.tsx`: câu trên màn đổi "Cài đặt nhà sáng tạo" (hai chỗ, bỏ "(nút bánh răng đầu trang)") thành "Cấu hình hệ thống → Thu nhập tác giả"; sửa cả chú thích đầu file.

- [x] **Step 1: Sửa `settingsEntryPoints.test.tsx`**: bỏ hai mock hộp; thêm mock `@/app/lib/confirm` và `useGuideManagement` (mặc định trả `overview: null`); trong mock `react` thêm `useRef: pick(actual.useRef, (current) => ({ current }))`, vì `AuthoringGuideManagement` gọi `useRef` và ca mới gọi màn này như một hàm. Giữ `host`, `render`, `find`; import kiểu `GoTo` từ `adminTodo`, `StaffRole` từ `types/auth`. Các ca:

```tsx
it('màn Hướng dẫn sáng tác: chỉ Administrator có payment.manage mới có nút', () => {
  const guide = (role: StaffRole, access: ReturnType<typeof map>) => render(<AuthoringGuideManagement role={role} />, access);
  expect(guide('Administrator', map(WITH_PAYMENT))).toContain(STORY_AI_BUTTON);
  expect(guide('Administrator', map(WITHOUT_PAYMENT))).not.toContain(STORY_AI_BUTTON);
  expect(guide('Moderator', map(WITH_PAYMENT))).not.toContain(STORY_AI_BUTTON);
});

it.each([
  ['Cài đặt nhà sáng tạo', 'author-income', (go: GoTo) => AdminCreators({ go })],
  ['Cài đặt gói', 'free-benefits', (go: GoTo) => AdminPlans({ go })],
  ['Cài đặt tạo truyện AI', 'regeneration', (go: GoTo) => AuthoringGuideManagement({ go, role: 'Administrator' })],
])('nút %s dẫn tới nhóm %s', async (label, group, view) => {
  const go = vi.fn();
  host.active = true;
  host.access = map(WITH_PAYMENT);
  host.begin();
  find(view(go), (_, props) => props.label === label)?.onClick?.();
  // Màn Hướng dẫn sáng tác hỏi bỏ bản nháp trước nên gọi `go` trễ vài nhịp.
  await vi.waitFor(() => expect(go).toHaveBeenCalledWith('system-settings', null, { group }));
});
```

Giữ ca `AdminCreators` có và không có `payment.manage`. Thêm ca bản nháp hướng dẫn đang sửa dở: đặt state `dirty` là `true` bằng cách gọi `onDirty` của `GuideItemEditor` (cho `useGuideManagement` trả một bản nháp có một mục, mở mục đó để sửa, rồi gọi lại màn sau `host.begin()`). `confirmDialog` trả `false` thì `go` không được gọi; trả `true` thì được gọi.

- [x] **Step 2: Sửa `aiCostStatsTab.test.tsx`**: bỏ mock `StoryAiSettingsDialog`. Thêm ca gọi `AiCostStatsTab({ ...props(), go })`, lấy `side.props.onEdit` của `StatsTabResults` rồi gọi; `go` nhận `('system-settings', null, { group: 'ai-cost' })`.

- [x] **Step 3: Chạy, phải fail**

Run: `npx vitest run tests/unit/staff/settingsEntryPoints.test.tsx tests/unit/staff/aiCostStatsTab.test.tsx`

- [x] **Step 4: Sửa code** theo bảng trên.

- [x] **Step 5: Chạy test**

Run: `npx vitest run tests/unit/staff`
Expected: tất cả pass, gồm `staffAccess.test.tsx` và `moderationPhase3Workspaces.test.tsx` không sửa.

---

### Task 5: Dọn phần cũ

**Việc này làm gì (nói dễ hiểu):** Xóa ba hộp cài đặt không còn ai mở, để sau này không có hai nơi sửa cùng một số.

- [x] **Step 1: Tìm nơi còn dùng**

Run: `git grep -nE "PlanSettingsDialog|CreatorSettingsDialog|StoryAiSettingsDialog|useSettingsDialog|PlanSettingsTabs" -- app tests`
Expected: chỉ còn trong chính năm file sẽ xóa, hai file test sẽ xóa và `adminPlansLibraryLimit.test.tsx`. Có nơi khác thì dừng và báo.

- [x] **Step 2: Chuyển nốt test.** Trong `adminPlansLibraryLimit.test.tsx`: import `DraftState` từ `plan-settings/planSettingsDraft`; bỏ hai khối `CreatorSettingsDialog …` cùng phần phụ chỉ chúng dùng. Thêm vào `planSettingsPanel.test.tsx` các ca chưa có:

| Ca cũ | Ca mới |
|---|---|
| Ô thời gian đọc không nằm ở mục Dùng thử | `free-benefits` không có ô "Thời gian đọc tối thiểu" |
| Gửi ba giới hạn dạng số nguyên | Sửa 4, 7, 50 ở `valid-reads`; body có đúng ba số |
| Ngày tạm giữ bằng 0 | Lưu được, body có `payoutAccountChangeHoldDays: 0` |
| Lưu ngân sách, giá token, ba giá media | `ai-cost`: 300000; 7600.5; 1560000; 234000; 416 |
| Lưu số lần sinh lại, học liệu bằng 0 | `regeneration`: `outlineRegenerationLimit: 1`, `learningRegenerationLimit: 0` |
| Không còn nhãn "Chưa áp dụng" | `creator-quota` không có chữ đó |

- [x] **Step 3: Xóa** `PlanSettingsDialog.tsx`, `CreatorSettingsDialog.tsx`, `StoryAiSettingsDialog.tsx`, `plan-settings/useSettingsDialog.tsx`, `plan-settings/PlanSettingsTabs.tsx`, `tests/unit/staff/creatorSettingsDialog.test.tsx`, `tests/unit/staff/planSettingsTabs.test.tsx`.

- [x] **Step 4: Bỏ `open`, `onClose`** khỏi `usePlanSettingsDraft`; sửa chú thích đầu hàm từ "hộp" sang "nhóm".

- [x] **Step 5: Dọn CSS** trong `plan-dialogs.css`: bỏ `.ps-tabs`, `.ps-tabs button`, `.ps-panel`, `.ps-panel[hidden]` và luật trong `@media` của chúng. Giữ `.ps-tab-dot`, `.ps-hint`, `.ps-footer`, `.ps-loading` và mọi lớp `.cp-…`. Tìm bằng `git grep` trước khi bỏ từng lớp.

- [x] **Step 6: Chạy**

Run: `npx vitest run tests/unit/staff` và lại lệnh ở Step 1
Expected: test pass; lệnh tìm không ra kết quả nào.

---

### Task 6: Kiểm tra toàn bộ

- [x] **Step 1: Chạy**

```
npm test
npm run lint
npm run typecheck:strict
npm run build
```

Expected: test, lint, build pass. `typecheck:strict` không có lỗi mới so với `origin/main` (trước đây có 6 lỗi ở các file test khác).

- [x] **Step 2: Kiểm bằng mắt (người review làm)** ở sáng và tối; 375px, 1100px và desktop:
- Đủ bốn tổ hợp quyền ở mục 5.1 của spec.
- Bốn nút cũ mở đúng nhóm; tải lại trang vẫn ở nhóm đó.
- Sửa dở rồi: đổi nhóm, bấm mục khác trên menu, bấm lại mục Cấu hình hệ thống, tải lại trang.
- Lưu một nhóm rồi mở Nhật ký thao tác: chỉ các số vừa sửa thay đổi. Sau khi thử, trả số về như cũ.
- Popup Sửa và Lịch sử của 21 số vẫn chạy như trước. Popup Tạo gói không đổi giao diện.

- [x] **Step 3: Báo cáo** theo mẫu Created / Modified / Deleted / Tests / Notes.
