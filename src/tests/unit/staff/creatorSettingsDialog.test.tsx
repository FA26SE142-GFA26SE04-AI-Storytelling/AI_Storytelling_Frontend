import { Children, cloneElement, isValidElement, type FormEvent, type ReactElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import CreatorSettingsDialog from "@/app/features/staff/CreatorSettingsDialog";
import StoryAiSettingsDialog from "@/app/features/staff/StoryAiSettingsDialog";
import type { PlanSettings } from "@/app/types/planSettings";

const host = vi.hoisted(() => {
  const state: unknown[] = [];
  let cursor = 0;
  const effects = new Set<number>();
  let effectCursor = 0;

  return {
    settings: vi.fn(),
    updateSettings: vi.fn(),
    begin() { cursor = 0; effectCursor = 0; },
    reset() { state.length = 0; effects.clear(); },
    useState<T>(initial: T) {
      const index = cursor++;
      if (index === state.length) state.push(initial);
      return [state[index] as T, (value: T | ((previous: T) => T)) => {
        state[index] = typeof value === "function" ? (value as (previous: T) => T)(state[index] as T) : value;
      }] as const;
    },
    useEffect(effect: () => void) {
      const index = effectCursor++;
      if (effects.has(index)) return;
      effects.add(index);
      effect();
    },
  };
});

vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useState: host.useState,
  useEffect: host.useEffect,
  useRef: <T,>(current: T) => ({ current }),
  useCallback: (callback: unknown) => callback,
}));

vi.mock("@/app/services/paymentService", () => ({
  adminPaymentService: { settings: host.settings, updateSettings: host.updateSettings },
}));
vi.mock("@/app/lib/confirm", () => ({ confirmDialog: async () => true }));
vi.mock("@/app/lib/toast", () => ({ showToast: vi.fn() }));

type Props = Record<string, unknown> & {
  children?: ReactNode;
  onSubmit?: (event: FormEvent) => Promise<void>;
  onClick?: () => void;
  onChange?: (raw: string) => void;
};

/** Gọi các component hàm một lần (không gọi tiếp bên trong), giữ PlanNumberField nguyên để đọc props. */
function expandOnce(node: ReactNode): ReactNode {
  if (Array.isArray(node)) return node.map(expandOnce);
  if (!isValidElement<Props>(node)) return node;
  if (typeof node.type === "function") return (node.type as (p: Props) => ReactNode)(node.props);
  const children = node.props.children;
  if (children === undefined) return node;
  return cloneElement(node as ReactElement<Props>, {}, expandOnce(children));
}

function find(tree: ReactNode, match: (type: unknown, props: Props) => boolean): Props | undefined {
  if (Array.isArray(tree)) {
    for (const child of tree) {
      const result = find(child, match);
      if (result) return result;
    }
  }
  if (!isValidElement<Props>(tree)) return undefined;
  return match(tree.type, tree.props) ? tree.props : find(tree.props.children, match);
}

function findAll(tree: ReactNode, match: (type: unknown, props: Props) => boolean, out: Props[] = []): Props[] {
  if (Array.isArray(tree)) { tree.forEach((child) => findAll(child, match, out)); return out; }
  if (!isValidElement<Props>(tree)) return out;
  if (match(tree.type, tree.props)) out.push(tree.props);
  findAll(tree.props.children, match, out);
  return out;
}

const settings: PlanSettings = {
  readingFundPercent: 40,
  creativeFundPercent: 10,
  minimumPayoutVnd: 0,
  creatorPeriodCloseDay: 1,
  payoutAccountChangeHoldDays: 3,
  creatorMonthlyAiCredits: 50,
  creatorMonthlySubmitCredits: 10,
  creatorWritingAssistPerDay: 20,
  partnerMonthlyAiCredits: 0,
  partnerMonthlySubmitCredits: 0,
  partnerWritingAssistPerDay: 20,
  partnerWindowDays: 90,
  partnerMinPublishedStories: 10,
  partnerMinCompletionPercent: 60,
  partnerMinValidReads: 600,
  partnerMaxViolationRemovals: 0,
  freeMaxChildProfiles: 1,
  freeWeeklyNewLibraryStories: 3,
  freeCanCopyRoadmapTemplates: false,
  freeReadAloudPerMonth: null,
  freeWritingAssistPerDay: 5,
  minimumReadSeconds: 60,
  validReadsPerStoryPerChildPerDay: 3,
  validReadsPerChildPerDay: 10,
  validReadsPerFamilyPerMonth: 200,
  trialAiCredits: 20,
  outlineRegenerationLimit: 3,
  contentRegenerationLimit: 2,
  imageRegenerationLimit: 3,
  audioRegenerationLimit: 2,
  aiTokenBudgetPerCredit: 250000,
  aiInputPricePerMillionTokensVnd: 7500,
  aiOutputPricePerMillionTokensVnd: 62500,
  updatedAt: null,
};

let Current: (p: { open: boolean; onClose: () => void }) => ReactNode = CreatorSettingsDialog;

function render() {
  host.begin();
  const form = find(Current({ open: true, onClose: () => {} }), (type) => type === "form");
  return { form, tree: expandOnce(Children.toArray(form?.children)) };
}

async function open(component: typeof Current = CreatorSettingsDialog, data: PlanSettings = settings) {
  Current = component;
  host.settings.mockResolvedValue({ success: true, data });
  host.updateSettings.mockResolvedValue({ success: true, data });
  render();
  await new Promise<void>((resolve) => setImmediate(resolve));
  return render();
}

const tab = (tree: ReactNode, label: string) =>
  find(tree, (_, props) => props.role === "tab" && find(props.children, (__, p) => p.children === label) !== undefined);
const panelOf = (tree: ReactNode, tabProps: Props | undefined) =>
  find(tree, (_, props) => props.role === "tabpanel" && props["aria-labelledby"] === tabProps?.id);
const titles = (panel: Props | undefined) =>
  findAll(panel?.children, (type, props) => type === "div" && props.className === "cp-section-title")
    .map((t) => find(t.children, (type) => type === "span")?.children);
const input = (tree: ReactNode, label: string) => find(tree, (_, props) => props.label === label);
const marker = (tabProps: Props | undefined, label: string) => find(tabProps?.children, (_, p) => p["aria-label"] === label);

const INCOME = "Thu nhập";
const VALID_READS = "Lượt đọc hợp lệ";
const PARTNER = "Đối tác";
const INVALID = "có giá trị chưa hợp lệ";
const saveButton = (tree: ReactNode) => find(tree, (type, props) => type === "button" && props.children === "Lưu thay đổi");

describe("CreatorSettingsDialog", () => {
  afterEach(() => {
    host.reset();
    vi.resetAllMocks();
  });

  it("có 3 tab Thu nhập, Lượt đọc hợp lệ, Đối tác với đúng mục", async () => {
    let { tree } = await open();
    expect(findAll(tree, (_, props) => props.role === "tab")).toHaveLength(3);
    expect(titles(panelOf(tree, tab(tree, INCOME)))).toEqual(["Quỹ nhà sáng tạo"]);
    expect(titles(panelOf(tree, tab(tree, VALID_READS)))).toEqual(["Lượt đọc hợp lệ cho nhà sáng tạo"]);
    tab(tree, PARTNER)?.onClick?.();
    ({ tree } = render());
    expect(titles(panelOf(tree, tab(tree, PARTNER)))).toEqual(["Tiêu chí lên nhà sáng tạo đối tác"]);
    expect(input(tree, "Số ngày tính * (30–365)")?.value).toBe(90);
    expect(input(tree, "Số truyện công khai tối thiểu * (1–1000)")?.value).toBe(10);
    expect(input(tree, "Tỷ lệ đọc hết tối thiểu * (0–100)")?.value).toBe(60);
    expect(input(tree, "Lượt đọc hợp lệ tối thiểu * (0–1000000)")?.value).toBe(600);
    expect(input(tree, "Số truyện bị gỡ vì vi phạm tối đa * (0–50)")?.value).toBe(0);
    expect(input(tree, "Số hồ sơ bé tối đa * (≥ 1)")).toBeUndefined();
  });

  it("đánh dấu tiêu chí đối tác ngoài khoảng là lỗi và không cho lưu", async () => {
    let { tree } = await open();
    tab(tree, PARTNER)?.onClick?.();
    ({ tree } = render());
    input(tree, "Số ngày tính * (30–365)")?.onChange?.("29");
    ({ tree } = render());
    expect(marker(tab(tree, PARTNER), INVALID)).toBeDefined();
    expect(saveButton(tree)).toBeUndefined();
  });

  it("gửi đủ ngưỡng tiêu chí đối tác khi lưu", async () => {
    let { tree } = await open();
    tab(tree, PARTNER)?.onClick?.();
    ({ tree } = render());
    input(tree, "Số ngày tính * (30–365)")?.onChange?.("45");
    const { form } = render();
    await form?.onSubmit?.({ preventDefault() {} } as FormEvent);
    expect(host.updateSettings).toHaveBeenCalledWith(expect.objectContaining({
      partnerWindowDays: 45,
      partnerMinPublishedStories: 10,
      partnerMinCompletionPercent: 60,
      partnerMinValidReads: 600,
      partnerMaxViolationRemovals: 0,
    }));
  });

  it("chặn lưu khi số truyện bị gỡ vì vi phạm tối đa vượt 50", async () => {
    let { tree } = await open();
    tab(tree, PARTNER)?.onClick?.();
    ({ tree } = render());
    input(tree, "Số truyện bị gỡ vì vi phạm tối đa * (0–50)")?.onChange?.("51");
    ({ tree } = render());
    expect(marker(tab(tree, PARTNER), INVALID)).toBeDefined();
    expect(saveButton(tree)).toBeUndefined();
    await find(tree, (type) => type === "form")?.onSubmit?.({ preventDefault() {} } as FormEvent);
    expect(host.updateSettings).not.toHaveBeenCalled();
  });

  it("gửi số truyện bị gỡ vì vi phạm tối đa khi lưu", async () => {
    let { tree } = await open();
    tab(tree, PARTNER)?.onClick?.();
    ({ tree } = render());
    input(tree, "Số truyện bị gỡ vì vi phạm tối đa * (0–50)")?.onChange?.("2");
    const { form } = render();
    await form?.onSubmit?.({ preventDefault() {} } as FormEvent);
    expect(host.updateSettings).toHaveBeenCalledWith(expect.objectContaining({ partnerMaxViolationRemovals: 2 }));
  });

  it("dùng mặc định khi API cũ thiếu tiêu chí đối tác và vẫn cho lưu trường khác", async () => {
    const { partnerWindowDays: _days, partnerMinPublishedStories: _stories,
      partnerMinCompletionPercent: _percent, partnerMinValidReads: _reads,
      partnerMaxViolationRemovals: _maxViolations, ...legacySettings } = settings;
    host.settings.mockResolvedValue({ success: true, data: legacySettings });
    host.updateSettings.mockResolvedValue({ success: true, data: settings });
    Current = CreatorSettingsDialog;
    render();
    await new Promise<void>((resolve) => setImmediate(resolve));
    let { tree } = render();
    tab(tree, PARTNER)?.onClick?.();
    ({ tree } = render());
    expect(input(tree, "Số ngày tính * (30–365)")?.value).toBe(90);
    expect(input(tree, "Số truyện công khai tối thiểu * (1–1000)")?.value).toBe(10);
    expect(input(tree, "Tỷ lệ đọc hết tối thiểu * (0–100)")?.value).toBe(60);
    expect(input(tree, "Lượt đọc hợp lệ tối thiểu * (0–1000000)")?.value).toBe(600);
    expect(input(tree, "Số truyện bị gỡ vì vi phạm tối đa * (0–50)")?.value).toBe(0);
    input(tree, "Mức chi tối thiểu cho nhà sáng tạo (đ) * (0 = không giới hạn)")?.onChange?.("50000");
    ({ tree } = render());
    expect(saveButton(tree)).toBeDefined();
  });

  it("lưu giữ giá trị mới nhất của hộp khác (E1)", async () => {
    let { tree } = await open();
    input(tree, "Mức chi tối thiểu cho nhà sáng tạo (đ) * (0 = không giới hạn)")?.onChange?.("50000");
    ({ tree } = render());
    host.settings.mockResolvedValueOnce({ success: true, data: { ...settings, freeMaxChildProfiles: 9 } });
    const { form } = render();
    await form?.onSubmit?.({ preventDefault() {} } as FormEvent);
    expect(host.updateSettings).toHaveBeenCalledWith(expect.objectContaining({ minimumPayoutVnd: 50000, freeMaxChildProfiles: 9 }));
  });
});

describe("StoryAiSettingsDialog", () => {
  afterEach(() => {
    host.reset();
    vi.resetAllMocks();
  });

  // Thay ca "không có thanh tab, có 4 ô sinh lại" theo spec 2026-12-14-ai-cost-tab-design.md mục 8: hộp nay có 2 tab.
  it("có 2 tab, tab đầu Ngân sách & chi phí đang mở; tab Sinh lại vẫn có 4 ô", async () => {
    const { tree } = await open(StoryAiSettingsDialog);
    expect(find(tree, (_, props) => props.role === "tablist")).toBeDefined();
    expect(findAll(tree, (_, props) => props.role === "tab")).toHaveLength(2);
    const budgetTab = tab(tree, "Ngân sách & chi phí");
    expect(budgetTab).toBeDefined();
    expect(panelOf(tree, budgetTab)?.hidden).toBe(false);
    expect(panelOf(tree, tab(tree, "Sinh lại"))?.hidden).toBe(true);
    expect(input(tree, "Ngân sách token mỗi lượt *")?.value).toBe(250000);
    expect(input(tree, "Trả lượt khi bỏ truyện mà dùng dưới *")).toBeUndefined();
    expect(String(titles(panelOf(tree, tab(tree, "Sinh lại")))[0])).toContain("Giới hạn sinh lại");
    expect(input(tree, "Dàn ý (lần) *")?.value).toBe(3);
    expect(input(tree, "Audio (lần) *")?.value).toBe(2);
  });

  it("lưu ngân sách và giá", async () => {
    let { tree } = await open(StoryAiSettingsDialog);
    input(tree, "Ngân sách token mỗi lượt *")?.onChange?.("300000");
    ({ tree } = render());
    input(tree, "Giá token vào *")?.onChange?.("7600.5");
    ({ tree } = render());
    expect(saveButton(tree)).toBeDefined();
    const { form } = render();
    await form?.onSubmit?.({ preventDefault() {} } as FormEvent);
    expect(host.updateSettings).toHaveBeenCalledWith(expect.objectContaining({
      aiTokenBudgetPerCredit: 300000, aiInputPricePerMillionTokensVnd: 7600.5,
    }));
  });

  it("nhập và lưu giá ảnh, giọng đọc, nghe lại; backend cũ không có thì ẩn ô", async () => {
    const withMedia = { ...settings, aiImageOutputPricePerMillionTokensVnd: 0, aiSpeechOutputPricePerMillionTokensVnd: 0, aiSpeechToTextPricePerMinuteVnd: 0 };
    let { tree } = await open(StoryAiSettingsDialog, withMedia);
    input(tree, "Giá ảnh tạo ra *")?.onChange?.("1560000");
    ({ tree } = render());
    input(tree, "Giá giọng đọc tạo ra *")?.onChange?.("234000");
    ({ tree } = render());
    input(tree, "Giá nghe lại giọng đọc *")?.onChange?.("416");
    const { form } = render();
    await form?.onSubmit?.({ preventDefault() {} } as FormEvent);
    expect(host.updateSettings).toHaveBeenCalledWith(expect.objectContaining({
      aiImageOutputPricePerMillionTokensVnd: 1560000, aiSpeechOutputPricePerMillionTokensVnd: 234000, aiSpeechToTextPricePerMinuteVnd: 416,
    }));
  });

  it("backend cũ không trả giá media thì không hiện 3 ô đó", async () => {
    const { tree } = await open(StoryAiSettingsDialog);
    expect(input(tree, "Giá token ra *")).toBeDefined();
    expect(input(tree, "Giá ảnh tạo ra *")).toBeUndefined();
  });

  it("giá 3 chữ số thập phân thì ẩn Lưu", async () => {
    let { tree } = await open(StoryAiSettingsDialog);
    input(tree, "Giá token ra *")?.onChange?.("62500.123");
    ({ tree } = render());
    expect(saveButton(tree)).toBeUndefined();
  });

  it("ô sai thì ẩn nút Lưu", async () => {
    let { tree } = await open(StoryAiSettingsDialog);
    input(tree, "Dàn ý (lần) *")?.onChange?.("99");
    ({ tree } = render());
    expect(saveButton(tree)).toBeUndefined();
  });

  it("lưu số lần sinh lại học liệu; backend cũ không trả thì hiện mặc định 3", async () => {
    let { tree } = await open(StoryAiSettingsDialog);
    expect(input(tree, "Học liệu (lần mỗi phần) *")?.value).toBe(3);
    input(tree, "Học liệu (lần mỗi phần) *")?.onChange?.("0");
    ({ tree } = render());
    expect(saveButton(tree)).toBeDefined();
    const { form } = render();
    await form?.onSubmit?.({ preventDefault() {} } as FormEvent);
    expect(host.updateSettings).toHaveBeenCalledWith(expect.objectContaining({ learningRegenerationLimit: 0, audioRegenerationLimit: 2 }));
  });

  it("lưu số lần sinh lại", async () => {
    let { tree } = await open(StoryAiSettingsDialog);
    input(tree, "Dàn ý (lần) *")?.onChange?.("1");
    ({ tree } = render());
    expect(saveButton(tree)).toBeDefined();
    const { form } = render();
    await form?.onSubmit?.({ preventDefault() {} } as FormEvent);
    expect(host.updateSettings).toHaveBeenCalledWith(expect.objectContaining({ outlineRegenerationLimit: 1 }));
  });
});
