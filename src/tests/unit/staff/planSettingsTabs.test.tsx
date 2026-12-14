import { Children, cloneElement, isValidElement, type FormEvent, type ReactElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import PlanSettingsDialog from "@/app/features/staff/PlanSettingsDialog";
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
  aiCreditRefundMaxUsedPercent: 30,
  aiInputPricePerMillionTokensVnd: 7500,
  aiOutputPricePerMillionTokensVnd: 62500,
  updatedAt: null,
};

function render() {
  host.begin();
  const form = find(PlanSettingsDialog({ open: true, onClose: () => {} }), (type) => type === "form");
  return { form, tree: expandOnce(Children.toArray(form?.children)) };
}

async function open() {
  host.settings.mockResolvedValue({ success: true, data: settings });
  host.updateSettings.mockResolvedValue({ success: true, data: settings });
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

const PARENT = "Phụ huynh";
const CREATORS = "Nhà sáng tạo";
const DIRTY = "có thay đổi chưa lưu";
const INVALID = "có giá trị chưa hợp lệ";

describe("PlanSettingsDialog tabs", () => {
  afterEach(() => {
    host.reset();
    vi.resetAllMocks();
  });

  it("mở mặc định ở tab Phụ huynh, các tab khác ẩn", async () => {
    const { tree } = await open();
    const parent = tab(tree, PARENT);
    const creators = tab(tree, CREATORS);
    expect(parent?.["aria-selected"]).toBe(true);
    expect(creators?.["aria-selected"]).toBe(false);
    expect(panelOf(tree, parent)?.hidden).toBe(false);
    expect(titles(panelOf(tree, parent))).toEqual(["Gói Miễn phí", "Dùng thử"]);
    expect(panelOf(tree, creators)?.hidden).toBe(true);
  });

  it("chuyển tab hiển thị đúng các mục của đối tượng", async () => {
    let { tree } = await open();
    tab(tree, CREATORS)?.onClick?.();
    ({ tree } = render());
    const creators = tab(tree, CREATORS);
    expect(creators?.["aria-selected"]).toBe(true);
    expect(panelOf(tree, creators)?.hidden).toBe(false);
    expect(panelOf(tree, tab(tree, PARENT))?.hidden).toBe(true);
    expect(titles(panelOf(tree, creators))).toEqual(["Hạn mức nhà sáng tạo", "Hạn mức đối tác"]);
  });

  it("chỉ còn tab Phụ huynh và Nhà sáng tạo, không còn cài đặt thu nhập, đối tác, sinh lại", async () => {
    const { tree } = await open();
    expect(findAll(tree, (_, props) => props.role === "tab")).toHaveLength(2);
    expect(input(tree, "Quỹ trên Gói Đọc (%) * (0–100)")).toBeUndefined();
    expect(input(tree, "Số ngày tính * (30–365)")).toBeUndefined();
    expect(input(tree, "Dàn ý (lần) *")).toBeUndefined();
  });

  it("giữ giá trị khi chuyển tab và đánh dấu tab có thay đổi", async () => {
    let { tree } = await open();
    expect(marker(tab(tree, PARENT), DIRTY)).toBeUndefined();
    input(tree, "Số hồ sơ bé tối đa * (≥ 1)")?.onChange?.("2");
    ({ tree } = render());
    tab(tree, CREATORS)?.onClick?.();
    ({ tree } = render());
    tab(tree, PARENT)?.onClick?.();
    ({ tree } = render());
    expect(input(tree, "Số hồ sơ bé tối đa * (≥ 1)")?.value).toBe(2);
    expect(marker(tab(tree, PARENT), DIRTY)).toBeDefined();
    expect(marker(tab(tree, CREATORS), DIRTY)).toBeUndefined();
    expect(find(tree, (type, props) => type === "button" && props.children === "Lưu thay đổi")).toBeDefined();
  });

  it("báo lỗi trên tab chứa ô sai và ẩn nút Lưu", async () => {
    let { tree } = await open();
    input(tree, "Số hồ sơ bé tối đa * (≥ 1)")?.onChange?.("0");
    ({ tree } = render());
    expect(marker(tab(tree, PARENT), INVALID)).toBeDefined();
    expect(marker(tab(tree, PARENT), DIRTY)).toBeUndefined();
    expect(marker(tab(tree, CREATORS), INVALID)).toBeUndefined();
    expect(find(tree, (type, props) => type === "button" && props.children === "Lưu thay đổi")).toBeUndefined();
  });

  it("tải lại cài đặt ngay trước khi lưu", async () => {
    let { tree } = await open();
    input(tree, "Số hồ sơ bé tối đa * (≥ 1)")?.onChange?.("4");
    ({ tree } = render());
    const { form } = render();
    await form?.onSubmit?.({ preventDefault() {} } as FormEvent);
    expect(host.settings).toHaveBeenCalledTimes(2);
    expect(host.settings.mock.invocationCallOrder[1]).toBeLessThan(host.updateSettings.mock.invocationCallOrder[0]);
    expect(host.updateSettings).toHaveBeenCalledWith(expect.objectContaining({ freeMaxChildProfiles: 4 }));
  });

  it("không lưu khi tải lại cài đặt thất bại", async () => {
    let { tree } = await open();
    input(tree, "Số hồ sơ bé tối đa * (≥ 1)")?.onChange?.("4");
    ({ tree } = render());
    host.settings.mockResolvedValueOnce({ success: false, data: null, message: "Lỗi mạng" });
    const { form } = render();
    await form?.onSubmit?.({ preventDefault() {} } as FormEvent);
    expect(host.updateSettings).not.toHaveBeenCalled();
  });

  it("vẫn lưu trường khác khi API cũ chưa trả số truyện vi phạm tối đa", async () => {
    const { partnerMaxViolationRemovals: _maxViolations, ...legacySettings } = settings;
    host.settings.mockResolvedValue({ success: true, data: legacySettings });
    host.updateSettings.mockResolvedValue({ success: true, data: settings });
    let { tree, form } = await open();
    input(tree, "Lượt AI dùng thử * (≥ 0)")?.onChange?.("25");
    ({ tree, form } = render());
    await form?.onSubmit?.({ preventDefault() {} } as FormEvent);

    expect(host.updateSettings).toHaveBeenCalledWith(expect.objectContaining({ trialAiCredits: 25, partnerMaxViolationRemovals: 0 }));
  });

  it("không còn nhãn chưa áp dụng ở hạn mức đối tác", async () => {
    const { tree } = await open();
    expect(find(tree, (_, props) => props.children === "Chưa áp dụng")).toBeUndefined();
  });

  it("gửi đủ cài đặt như trước khi lưu", async () => {
    let { tree } = await open();
    input(tree, "Lượt AI dùng thử * (≥ 0)")?.onChange?.("25");
    const { form } = render();
    await form?.onSubmit?.({ preventDefault() {} } as FormEvent);
    const { updatedAt: _updatedAt, ...rest } = settings;
    expect(host.updateSettings).toHaveBeenCalledWith({ ...rest, trialAiCredits: 25 });
    ({ tree } = render());
    expect(marker(tab(tree, PARENT), DIRTY)).toBeUndefined();
  });
});
