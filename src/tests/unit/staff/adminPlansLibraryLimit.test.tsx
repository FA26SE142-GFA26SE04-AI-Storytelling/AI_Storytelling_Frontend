import { Children, cloneElement, isValidElement, type FormEvent, type ReactElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminPlans } from "@/app/features/staff/AdminSystem";
import CreatePlanBenefitsSection from "@/app/features/staff/plan-settings/CreatePlanBenefitsSection";
import PlanFreeSections from "@/app/features/staff/plan-settings/PlanFreeSections";
import PlanSettingsDialog, { type DraftState } from "@/app/features/staff/PlanSettingsDialog";
import CreatorSettingsDialog from "@/app/features/staff/CreatorSettingsDialog";
import type { AdminSubscriptionPlanDto } from "@/app/types/backendContracts";
import type { PlanBenefitsInput, PlanSettings } from "@/app/types/planSettings";

const host = vi.hoisted(() => {
  const state: unknown[] = [];
  let cursor = 0;
  const effects = new Set<number>();
  let effectCursor = 0;

  return {
    plans: vi.fn(),
    updatePlan: vi.fn(),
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
  adminPaymentService: {
    plans: host.plans,
    updatePlan: host.updatePlan,
    settings: host.settings,
    updateSettings: host.updateSettings,
  },
}));

vi.mock("@/app/lib/confirm", () => ({ confirmDialog: async () => true }));
vi.mock("@/app/lib/toast", () => ({ showToast: vi.fn() }));

type Props = {
  children?: ReactNode;
  label?: string;
  checked?: boolean;
  disabled?: boolean;
  value?: number | string;
  onSubmit?: (event: FormEvent) => Promise<void>;
  onClick?: () => void | Promise<void>;
  onChange?: (event: { target: { value?: string; checked?: boolean } }) => void;
};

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

function field(tree: ReactNode, label: string) {
  const wrapper = find(tree, (type, props) => type === "label"
    && (Array.isArray(props.children) ? props.children : [props.children]).some(
      (child) => child === label || (isValidElement<Props>(child) && child.props.children === label),
    ));
  return find(wrapper?.children, (type) => type === "input");
}

const benefits: PlanBenefitsInput = {
  maxChildProfiles: 4,
  weeklyNewLibraryStories: null,
  canCopyRoadmapTemplates: true,
  readAloudPerMonth: 8,
  writingAssistPerDay: 2,
};

const readingPlan = {
  id: 1,
  name: "Gói Đọc",
  planType: "Reading",
  priceVnd: 50000,
  aiCredits: 0,
  isActive: true,
  benefits,
} satisfies AdminSubscriptionPlanDto & { benefits: PlanBenefitsInput };

const limitLabel = "Lượt đọc thư viện mỗi chu kỳ";
const unlimitedLabel = "Không giới hạn";
const libraryLimitNote = "Mỗi lần bắt đầu đọc một truyện tính 1 lượt; đọc tiếp truyện đang dở không tính.";

function render() {
  host.begin();
  return AdminPlans();
}

async function openPlan(plan: AdminSubscriptionPlanDto) {
  host.plans.mockResolvedValue({ success: true, data: [plan] });
  host.updatePlan.mockResolvedValue({ success: true, data: plan });
  render();
  await Promise.resolve();
  const edit = find(render(), (_, props) => props.label === `Sửa ${plan.name}`);
  expect(edit?.onClick).toBeDefined();
  await edit?.onClick?.();
  return render();
}

function saveButton(tree: ReactNode) {
  return find(tree, (type, props) => type === "button" && props.children === "Lưu");
}

function change(input: Props | undefined, target: { value?: string; checked?: boolean }) {
  expect(input?.onChange).toBeDefined();
  input?.onChange?.({ target });
}

describe("AdminPlans library limit", () => {
  afterEach(() => {
    host.reset();
    vi.resetAllMocks();
  });

  it("admin plan forms use read labels", async () => {
    const editForm = await openPlan(readingPlan);
    const noop = () => {};
    const createForm = CreatePlanBenefitsSection({
      maxChildProfiles: 4, setMaxChildProfiles: noop,
      weeklyUnlimited: false, setWeeklyUnlimited: noop,
      weeklyStories: 60, setWeeklyStories: noop,
      canCopyRoadmapTemplates: true, setCanCopyRoadmapTemplates: noop,
      readAloudUnlimited: true, setReadAloudUnlimited: noop,
      readAloudStories: "", setReadAloudStories: noop,
      writingAssistPerDay: 0, setWritingAssistPerDay: noop,
    });

    for (const form of [createForm, editForm]) {
      expect(find(form, (_, props) => props.children === "Lượt đọc thư viện mỗi chu kỳ")).toBeDefined();
      expect(find(form, (type, props) => type === "small" && props.children === libraryLimitNote)).toBeDefined();
    }
  });

  it("free settings label is reads per week", () => {
    const draft = {
      freeMaxChildProfiles: 4,
      freeWeeklyNewLibraryStories: 7,
      freeCanCopyRoadmapTemplates: true,
      freeReadAloudPerMonth: null,
      freeWritingAssistPerDay: 0,
      minimumReadSeconds: 60,
      trialAiCredits: 0,
    } as DraftState;
    const form = PlanFreeSections({ draft, onChange: () => {} });
    expect(find(form, (_, props) => props.children === "Lượt đọc thư viện mỗi tuần")).toBeDefined();
  });

  it("explains how opening stories uses the free weekly allowance", () => {
    const draft = {
      freeMaxChildProfiles: 4,
      freeWeeklyNewLibraryStories: 7,
      freeCanCopyRoadmapTemplates: true,
      freeReadAloudPerMonth: null,
      freeWritingAssistPerDay: 0,
      minimumReadSeconds: 60,
      trialAiCredits: 0,
    } as DraftState;
    const form = PlanFreeSections({ draft, onChange: () => {} });
    expect(find(form, (type, props) => type === "small" && props.children === libraryLimitNote)).toBeDefined();
  });

  it("shows library limit field prefilled for reading plan", async () => {
    const tree = await openPlan(readingPlan);

    expect(field(tree, unlimitedLabel)?.checked).toBe(true);
    expect(field(tree, limitLabel)?.disabled).toBe(true);
  });

  it("saves full benefits with new library limit", async () => {
    const tree = await openPlan(readingPlan);
    change(field(tree, unlimitedLabel), { checked: false });
    change(field(render(), limitLabel), { value: "24" });

    const save = saveButton(render());
    expect(save?.disabled).toBe(false);
    await save?.onClick?.();

    expect(host.updatePlan).toHaveBeenCalledWith(1, {
      name: readingPlan.name,
      priceVnd: readingPlan.priceVnd,
      aiCredits: readingPlan.aiCredits,
      isActive: readingPlan.isActive,
      benefits: { ...benefits, weeklyNewLibraryStories: 24 },
    });
  });

  it("does not send benefits when only name changes", async () => {
    const tree = await openPlan(readingPlan);
    change(field(tree, "Tên gói"), { value: "Gói Đọc mới" });

    const save = saveButton(render());
    expect(save?.disabled).toBe(false);
    await save?.onClick?.();

    expect(host.updatePlan).toHaveBeenCalledWith(1, {
      name: "Gói Đọc mới",
      priceVnd: readingPlan.priceVnd,
      aiCredits: readingPlan.aiCredits,
      isActive: readingPlan.isActive,
    });
  });

  it("hides library field for add-on and when benefits missing", async () => {
    const addOn = { ...readingPlan, planType: "AddOn" as const };
    const legacyReading: AdminSubscriptionPlanDto = {
      id: readingPlan.id,
      name: readingPlan.name,
      planType: "Reading",
      priceVnd: readingPlan.priceVnd,
      aiCredits: readingPlan.aiCredits,
      isActive: readingPlan.isActive,
    };

    for (const plan of [addOn, legacyReading]) {
      host.reset();
      const tree = await openPlan(plan);
      expect(field(tree, "Tên gói")).toBeDefined();
      expect(field(tree, limitLabel)).toBeUndefined();
      expect(field(tree, unlimitedLabel)).toBeUndefined();
    }
  });

  it("blocks save for negative or empty library limit", async () => {
    const creativePlan = {
      ...readingPlan,
      planType: "Creative" as const,
      benefits: { ...benefits, weeklyNewLibraryStories: 12 },
    };
    const tree = await openPlan(creativePlan);
    change(field(tree, "Tên gói"), { value: "Gói mới" });

    for (const value of ["-1", "", "2.5"]) {
      change(field(render(), limitLabel), { value });
      expect(saveButton(render())?.disabled).toBe(true);
    }
    expect(host.updatePlan).not.toHaveBeenCalled();
  });
});

const settings: PlanSettings = {
  readingFundPercent: 40,
  creativeFundPercent: 10,
  minimumPayoutVnd: 0,
  creatorPeriodCloseDay: 1,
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

const validReadTitle = "Lượt đọc hợp lệ cho nhà sáng tạo";
const minimumReadLabel = "Thời gian đọc tối thiểu (giây) * (1–3600)";
const perStoryLabel = "Số lượt mỗi truyện / trẻ / ngày * (1–10)";
const perChildLabel = "Số lượt mỗi trẻ / ngày * (1–100)";
const perFamilyLabel = "Số lượt mỗi gia đình / tháng * (1–3000)";

/** Gọi mỗi component hàm một lần (kể cả khi nằm trong panel của tab), không gọi tiếp bên trong. */
function expandOnce(node: ReactNode): ReactNode {
  if (Array.isArray(node)) return node.map(expandOnce);
  if (!isValidElement<Props>(node)) return node;
  if (typeof node.type === "function") return (node.type as (props: Props) => ReactNode)(node.props);
  if (node.props.children === undefined) return node;
  return cloneElement(node as ReactElement<Props>, {}, expandOnce(node.props.children));
}

/** Lượt đọc hợp lệ và ngày tạm giữ chi trả nằm ở hộp Cài đặt nhà sáng tạo; mục Dùng thử ở hộp Cài đặt gói. */
let SettingsDialog: (p: { open: boolean; onClose: () => void }) => ReactNode = CreatorSettingsDialog;

function renderSettings() {
  host.begin();
  const tree = SettingsDialog({ open: true, onClose: () => {} });
  const form = find(tree, (type) => type === "form");
  const sections = Children.toArray(form?.children).map(expandOnce);
  return { form, sections };
}

describe("CreatorSettingsDialog valid read limits", () => {
  afterEach(() => {
    SettingsDialog = CreatorSettingsDialog;
    host.reset();
    vi.resetAllMocks();
  });

  async function openSettings(dialog: typeof SettingsDialog = CreatorSettingsDialog) {
    SettingsDialog = dialog;
    host.settings.mockResolvedValue({ success: true, data: settings });
    host.updateSettings.mockResolvedValue({ success: true, data: settings });
    renderSettings();
    await new Promise<void>((resolve) => setImmediate(resolve));
    return renderSettings();
  }

  it("hiển thị bốn ô trong mục lượt đọc hợp lệ và chuyển ô thời gian đọc khỏi mục dùng thử", async () => {
    const { sections } = await openSettings();
    const validReads = sections.find((section) => find(section, (_, props) => props.children === validReadTitle));
    expect(validReads).toBeDefined();
    for (const [label, value] of [[minimumReadLabel, 60], [perStoryLabel, 3], [perChildLabel, 10], [perFamilyLabel, 200]]) {
      expect(find(validReads, (_, props) => props.label === label)?.value).toBe(value);
    }
    host.reset();
    const { sections: planSections } = await openSettings(PlanSettingsDialog);
    const trial = planSections.find((section) => find(section, (_, props) => props.children === "Dùng thử"));
    expect(trial).toBeDefined();
    expect(find(trial, (_, props) => props.label === minimumReadLabel)).toBeUndefined();
  });

  it.each(["0", "11"])("chặn lưu khi lượt mỗi truyện là %s", async (value) => {
    const { sections } = await openSettings();
    const input = find(sections, (_, props) => props.label === perStoryLabel);
    expect(input?.onChange).toBeDefined();
    (input?.onChange as unknown as (raw: string) => void)(value);
    const { form } = renderSettings();
    expect(find(form?.children, (type, props) => type === "button" && props.children === "Lưu thay đổi")).toBeUndefined();
    await form?.onSubmit?.({ preventDefault() {} } as FormEvent);
    expect(host.updateSettings).not.toHaveBeenCalled();
  });

  it("gửi ba giới hạn dưới dạng số nguyên khi lưu", async () => {
    await openSettings();
    for (const [label, value] of [[perStoryLabel, "4"], [perChildLabel, "7"], [perFamilyLabel, "50"]]) {
      const input = find(renderSettings().sections, (_, props) => props.label === label);
      expect(input?.onChange).toBeDefined();
      (input?.onChange as unknown as (raw: string) => void)(value);
    }
    const { form } = renderSettings();
    expect(form?.onSubmit).toBeDefined();
    await form?.onSubmit?.({ preventDefault() {} } as FormEvent);
    expect(host.updateSettings).toHaveBeenCalledWith(expect.objectContaining({
      validReadsPerStoryPerChildPerDay: 4,
      validReadsPerChildPerDay: 7,
      validReadsPerFamilyPerMonth: 50,
    }));
  });
});

describe("CreatorSettingsDialog payout account change hold", () => {
  afterEach(() => {
    host.reset();
    vi.resetAllMocks();
  });

  it.each(["31", "0"])("validates and submits hold days set to %s", async (value) => {
    const response = { ...settings, payoutAccountChangeHoldDays: 3 };
    host.settings.mockResolvedValue({ success: true, data: response });
    host.updateSettings.mockResolvedValue({ success: true, data: response });
    renderSettings();
    await new Promise<void>((resolve) => setImmediate(resolve));

    const label = "Số ngày tạm giữ chi trả sau khi Creator đổi thông tin nhận tiền * (0 = không giữ)";
    const input = find(renderSettings().sections, (_, props) => props.label === label);
    expect(input?.value).toBe(3);
    (input?.onChange as unknown as (raw: string) => void)(value);
    const { form } = renderSettings();
    const save = find(form?.children, (type, props) => type === "button" && props.children === "Lưu thay đổi");
    await form?.onSubmit?.({ preventDefault() {} } as FormEvent);

    if (value === "31") {
      expect(save).toBeUndefined();
      expect(host.updateSettings).not.toHaveBeenCalled();
    } else {
      expect(save?.disabled).toBe(false);
      expect(host.updateSettings).toHaveBeenCalledWith(
        expect.objectContaining({ payoutAccountChangeHoldDays: 0 }),
      );
    }
  });
});
