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

  it("gửi đủ 39 số", async () => {
    await open("free-benefits");
    await type("Lượt AI dùng thử", "25");
    await submit();
    const { updatedAt: _updatedAt, ...rest } = planSettings;
    expect(env.updateSettings).toHaveBeenCalledWith({ ...rest, trialAiCredits: 25 });
  });

  it.each<[string, [string, string][], Partial<PlanSettings>]>([
    ["valid-reads", [["Số lượt mỗi truyện / trẻ / ngày", "4"], ["Số lượt mỗi trẻ / ngày", "7"], ["Số lượt mỗi gia đình / tháng", "50"]],
      { validReadsPerStoryPerChildPerDay: 4, validReadsPerChildPerDay: 7, validReadsPerFamilyPerMonth: 50 }],
    ["author-income", [["Số ngày tạm giữ chi trả", "0"]], { payoutAccountChangeHoldDays: 0 }],
    ["author-income", [["Quỹ trên Gói bổ sung có lượt đọc", "0"]], { addOnFundPercent: 0 }],
    ["partner-criteria", [["Số ngày tính", "45"], ["Số truyện bị gỡ vì vi phạm tối đa", "2"]], { partnerWindowDays: 45, partnerMaxViolationRemovals: 2 }],
    ["ai-cost", [["Ngân sách token mỗi lượt", "300000"], ["Giá token vào", "7600.5"], ["Giá ảnh tạo ra", "1560000"],
      ["Giá giọng đọc tạo ra", "234000"], ["Giá nghe lại giọng đọc", "416"]],
      { aiTokenBudgetPerCredit: 300000, aiInputPricePerMillionTokensVnd: 7600.5, aiImageOutputPricePerMillionTokensVnd: 1560000,
        aiSpeechOutputPricePerMillionTokensVnd: 234000, aiSpeechToTextPricePerMinuteVnd: 416 }],
    ["regeneration", [["Dàn ý (lần)", "1"], ["Học liệu (lần mỗi phần)", "0"]], { outlineRegenerationLimit: 1, learningRegenerationLimit: 0 }],
  ])("%s: gửi đúng số vừa sửa, các số khác giữ nguyên", async (id, edits, changed) => {
    await open(id);
    for (const [label, value] of edits) await type(label, value);
    expect(host.button("Lưu thay đổi")).toBeDefined();
    await submit();
    const { updatedAt: _updatedAt, ...rest } = planSettings;
    expect(env.updateSettings).toHaveBeenCalledWith({ ...rest, ...changed });
  });

  it("backend cũ chưa có tỷ lệ gói bổ sung: không hiện ô, không gửi lên, vẫn lưu được ô khác", async () => {
    const { addOnFundPercent: _addOn, ...old } = planSettings;
    await open("author-income", old);
    expect(field("Quỹ trên Gói bổ sung có lượt đọc")).toBeUndefined();
    await type("Quỹ trên Gói Đọc", "35");
    await submit();
    expect(env.updateSettings.mock.calls[0][0]).toMatchObject({ readingFundPercent: 35, addOnFundPercent: undefined });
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
    ["author-income", "Quỹ trên Gói bổ sung có lượt đọc", "101"], ["author-income", "Quỹ trên Gói bổ sung có lượt đọc", ""],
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

it("ô thời gian đọc không nằm ở Quyền lợi miễn phí, Hạn mức sáng tạo không còn nhãn chưa áp dụng", async () => {
  await open("free-benefits");
  expect(field("Thời gian đọc tối thiểu")).toBeUndefined();
  host.unmount();
  await open("creator-quota");
  expect(host.text()).toContain("Hạn mức đối tác");
  expect(host.text()).not.toContain("Chưa áp dụng");
});

it("rời cây thì báo không còn sửa dở", async () => {
  await open("valid-reads");
  await type("Số lượt mỗi trẻ / ngày", "7");
  host.unmount();
  expect(env.onState).toHaveBeenLastCalledWith({ groupId: null, status: null, dirty: false, saving: false });
});
