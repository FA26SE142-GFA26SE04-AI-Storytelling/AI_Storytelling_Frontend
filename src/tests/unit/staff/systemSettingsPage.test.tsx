import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHost } from "@/tests/unit/helpers/hookHost";
import { planSettings } from "@/tests/unit/helpers/planSettings";

const env = vi.hoisted(() => ({
  list: vi.fn(), tale: vi.fn(), settings: vi.fn(), updateSettings: vi.fn(), confirm: vi.fn(),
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
vi.mock("@/app/services/taleOperationsService", () => ({ taleOperationsService: { get: env.tale, setEnabled: vi.fn(), history: vi.fn() } }));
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

describe("ghi chú quỹ của gói bổ sung", () => {
  const NOTE = "Gói bổ sung có lượt đọc cũng góp quỹ: theo tỷ lệ Gói Đọc, hoặc theo tỷ lệ Gói Sáng tạo nếu gói có thêm lượt AI. Gói bổ sung không có lượt đọc thì không góp. Đổi tỷ lệ chỉ áp dụng cho giao dịch tạo sau khi lưu; gói đã mua giữ tỷ lệ cũ đến hết chu kỳ.";
  it("hiện ở nhóm Thu nhập tác giả", async () => {
    env.group = "author-income";
    await open(OPERATE, PAY);
    expect(host.text()).toContain(NOTE);
  });
  it("không hiện ở nhóm Lượt đọc hợp lệ", async () => {
    env.group = "valid-reads";
    await open(OPERATE, PAY);
    expect(child()?.value).toBe(10);
    expect(host.text()).not.toContain("Gói bổ sung có lượt đọc cũng góp quỹ");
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

describe("nhóm Trợ lý kể chuyện", () => {
  beforeEach(() => {
    env.list.mockResolvedValue({ success: true, data: [...ITEMS, setting("Tale", "Trợ lý kể chuyện", "Số lượt Tale nhớ")] });
    env.tale.mockResolvedValue({ success: true, data: {
      state: "Running", enabled: true, version: 1, lastChange: null, period: "24h", turns: 0, answered: 0, medianReplyMs: null, unanswered: [],
    } });
  });
  it("chỉ tải khi mở nhóm, hiện công tắc cùng số lượt nhớ, bấm Tải lại thì tải lại", async () => {
    await open(OPERATE, PAY);
    expect(env.tale).not.toHaveBeenCalled();
    await pick("Trợ lý kể chuyện");
    expect(env.group).toBe("Tale");
    for (const text of ["Hoạt động của Tale", "Số lượt Tale nhớ", "Lượt nói với Tale"]) expect(host.text()).toContain(text);
    expect(host.text()).not.toContain("Hạn khiếu nại sự kiện");
    host.button("Tải lại")!.onClick();
    await settle();
    expect(env.tale).toHaveBeenCalledTimes(2);
  });
  it.each(["so luot tale nho", "cau chua dap duoc"])("tìm %s thì ra nhóm này", async (text) => {
    await open(OPERATE, PAY);
    await search(text);
    expect(host.text()).toContain("Hoạt động của Tale");
    expect(host.text()).not.toContain("Không có cấu hình nào khớp");
  });
  it("chỉ có quyền thanh toán thì không thấy và không gọi API", async () => {
    env.group = "Tale";
    await open(PAY);
    expect(host.text()).not.toContain("Trợ lý kể chuyện");
    expect(env.tale).not.toHaveBeenCalled();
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
