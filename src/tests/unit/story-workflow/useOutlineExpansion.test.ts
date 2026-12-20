import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Host giả lập vòng đời React hook trong môi trường Node (cùng cách với useLibraryCatalog.test.tsx).
const host = vi.hoisted(() => {
  type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
  const slots: Slot[] = [];
  let cursor = 0;
  let effects: (() => void)[] = [];
  const sameDeps = (a: readonly unknown[] | undefined, b: readonly unknown[]) =>
    !!a && a.length === b.length && b.every((value, index) => Object.is(value, a[index]));
  return {
    begin() { cursor = 0; effects = []; },
    commit() { const pending = [...effects]; effects = []; pending.forEach((effect) => effect()); },
    reset() { slots.forEach((slot) => slot.cleanup?.()); slots.length = 0; effects = []; },
    useState<T>(initial: T | (() => T)) {
      const index = cursor++;
      if (!slots[index]) slots[index] = { value: typeof initial === "function" ? (initial as () => T)() : initial };
      return [slots[index].value as T, (next: T | ((current: T) => T)) => {
        slots[index].value = typeof next === "function" ? (next as (current: T) => T)(slots[index].value as T) : next;
      }] as const;
    },
    useRef<T>(initial: T) { const index = cursor++; slots[index] ??= { value: { current: initial } }; return slots[index].value as { current: T }; },
    useCallback<T>(fn: T, deps: readonly unknown[]) {
      const index = cursor++;
      if (!slots[index] || !sameDeps(slots[index].deps, deps)) slots[index] = { value: fn, deps };
      return slots[index].value as T;
    },
    useEffect(effect: () => void | (() => void), deps: readonly unknown[]) {
      const index = cursor++;
      if (!sameDeps(slots[index]?.deps, deps)) {
        effects.push(() => { slots[index]?.cleanup?.(); slots[index] = { deps, cleanup: effect() || undefined }; });
      }
    },
  };
});

const api = vi.hoisted(() => ({ create: vi.fn(), draft: vi.fn(), get: vi.fn(), cancel: vi.fn(), close: vi.fn() }));

vi.mock("react", () => ({ useState: host.useState, useRef: host.useRef, useCallback: host.useCallback, useEffect: host.useEffect }));
vi.mock("@/app/services/parentOutlineExpansionService", () => ({ parentOutlineExpansionService: api }));

import type * as B from "@/app/types/backendContracts";
import { isRecordedAiFailure, isUncertainFailure, useOutlineExpansion } from "@/app/features/story-workflow/useOutlineExpansion";

const dto = (patch: Partial<B.OutlineExpansionDto> = {}): B.OutlineExpansionDto => ({
  expansionId: 7, sectionKey: "events", status: "Open", taskRevision: 1, isRunning: false, result: null, errorCode: null, pollUrl: null, ...patch,
});
const ok = (data: B.OutlineExpansionDto) => ({ success: true, status: 200, message: "", data, errors: null });
const fail = (status: number, ...errors: string[]) => ({ success: false, status, message: errors[0] ?? "", data: null, errors });
const request: B.CreateOutlineExpansionRequest = {
  operationId: "create-1", revisionToken: "r", baseVersionId: 1, sectionKey: "events", cursorIndex: 0, goal: null, constraints: null,
  targetChildProfileId: 3, editorSnapshot: { title: "T", content: "C" },
  outline: { templateId: null, catalogVersion: null, sections: [{ supportGroup: "events", title: "Diễn biến", lines: [{ key: "events_a", label: "", value: "Mất bóng" }] }] },
};

function renderHook<R>(hook: () => R) {
  const run = () => { host.begin(); const value = hook(); host.commit(); return value; };
  run();
  return { get current() { return run(); } };
}

beforeEach(() => { host.reset(); Object.values(api).forEach((fn) => fn.mockReset()); });

describe("isUncertainFailure", () => {
  it("chỉ coi mất kết nối hoặc lỗi máy chủ không có mã AI đã ghi nhận là chưa rõ kết quả", () => {
    expect(isUncertainFailure(0)).toBe(true);
    expect(isUncertainFailure(500, ["Network error"])).toBe(true);
    expect(isUncertainFailure(502)).toBe(true);
    expect(isUncertainFailure(504, ["AI_TIMEOUT"])).toBe(false);
    expect(isUncertainFailure(502, ["AI_OUTPUT_INVALID"])).toBe(false);
    expect(isUncertainFailure(502, ["AI_SERVICE_UNAVAILABLE"])).toBe(false);
    expect(isUncertainFailure(409, ["TASK_BUSY"])).toBe(false);
    expect(isUncertainFailure(429, ["ASSISTANCE_DAILY_LIMIT"])).toBe(false);
  });
  it("nhận ra các mã lỗi AI mà backend đã ghi lên dòng expansion", () => {
    expect(isRecordedAiFailure(["AI_OUTPUT_REJECTED"])).toBe(true);
    expect(isRecordedAiFailure(["OUTLINE_INVALID"])).toBe(false);
    expect(isRecordedAiFailure(null)).toBe(false);
  });
});

describe("useOutlineExpansion", () => {
  it("lỗi AI 504 đã ghi nhận: lấy dòng Failed về, không kẹt ở trạng thái chưa rõ", async () => {
    api.create.mockResolvedValue(ok(dto()));
    api.draft.mockResolvedValue(fail(504, "AI_TIMEOUT"));
    api.get.mockResolvedValue(ok(dto({ status: "Failed", errorCode: "AI_TIMEOUT", taskRevision: 3 })));
    const h = renderHook(() => useOutlineExpansion(1));
    await h.current.start(request);
    expect(api.get).toHaveBeenCalledWith(1, 7);
    expect(h.current.uncertain).toBe(false);
    expect(h.current.expansion?.status).toBe("Failed");
    expect(h.current.expansion?.errorCode).toBe("AI_TIMEOUT");
  });

  it("sau lỗi AI vẫn được bắt đầu lần viết mới bằng một lần tạo mới", async () => {
    api.create.mockResolvedValueOnce(ok(dto())).mockResolvedValueOnce(ok(dto({ expansionId: 8 })));
    api.draft.mockResolvedValueOnce(fail(502, "AI_OUTPUT_INVALID")).mockResolvedValueOnce(ok(dto({ expansionId: 8, status: "Ready" })));
    api.get.mockResolvedValue(ok(dto({ status: "Failed", errorCode: "AI_OUTPUT_INVALID" })));
    const h = renderHook(() => useOutlineExpansion(1));
    await h.current.start(request);
    await h.current.start({ ...request, operationId: "create-2" });
    expect(api.create).toHaveBeenCalledTimes(2);
    expect(h.current.expansion?.expansionId).toBe(8);
    expect(h.current.expansion?.status).toBe("Ready");
  });

  it("mất kết nối giữa chừng: Thử lại gửi lại đúng lệnh draft cũ (cùng operationId)", async () => {
    api.create.mockResolvedValue(ok(dto()));
    api.draft.mockResolvedValueOnce(fail(0, "Network error")).mockResolvedValueOnce(ok(dto({ status: "Ready" })));
    const h = renderHook(() => useOutlineExpansion(1));
    await h.current.start(request);
    expect(h.current.uncertain).toBe(true);
    expect(api.get).not.toHaveBeenCalled();
    await h.current.retry();
    expect(api.draft).toHaveBeenCalledTimes(2);
    expect(api.draft.mock.calls[1][2]).toEqual(api.draft.mock.calls[0][2]);
    expect(h.current.uncertain).toBe(false);
    expect(h.current.expansion?.status).toBe("Ready");
  });

  it("lỗi nghiệp vụ 4xx không bị coi là chưa rõ và không gọi lấy lại", async () => {
    api.create.mockResolvedValue(fail(429, "ASSISTANCE_DAILY_LIMIT"));
    const h = renderHook(() => useOutlineExpansion(1));
    await h.current.start(request);
    expect(h.current.uncertain).toBe(false);
    expect(h.current.message).toBe("ASSISTANCE_DAILY_LIMIT");
    expect(api.draft).not.toHaveBeenCalled();
  });
});

describe("useOutlineExpansion theo dõi lệnh draft còn treo", () => {
  afterEach(() => { host.reset(); vi.useRealTimers(); });
  const result = { resultType: "SectionDraft", text: "Thỏ Bông che mưa cho Sóc Nâu.", coveredLineKeys: ["events_a"], warnings: [], assumptions: [], provider: "g", model: "m", promptVersion: "v" };
  async function tick<R>(h: { current: R }, times = 1) {
    for (let i = 0; i < times; i++) { await vi.advanceTimersByTimeAsync(2500); void h.current; }
  }

  it("draft không trả về nhưng GET thấy Ready thì nhả busy và hiện đoạn văn", async () => {
    vi.useFakeTimers();
    api.create.mockResolvedValue(ok(dto()));
    api.draft.mockReturnValue(new Promise(() => {}));
    let calls = 0;
    api.get.mockImplementation(async () => (++calls <= 1
      ? ok(dto({ status: "Running", isRunning: true, taskRevision: 2 }))
      : ok(dto({ status: "Ready", taskRevision: 3, result }))));
    const h = renderHook(() => useOutlineExpansion(1));
    void h.current.start(request);
    await tick(h, 5);
    expect(h.current.expansion?.status).toBe("Ready");
    expect(h.current.expansion?.result?.text).toBe(result.text);
    expect(h.current.busy).toBe(false);
  });

  it("vòng hỏi lại vẫn chạy trong lúc lệnh draft còn treo", async () => {
    vi.useFakeTimers();
    api.create.mockResolvedValue(ok(dto()));
    api.draft.mockReturnValue(new Promise(() => {}));
    api.get.mockResolvedValue(ok(dto()));
    const h = renderHook(() => useOutlineExpansion(1));
    void h.current.start(request);
    await tick(h, 4);
    expect(api.get.mock.calls.length).toBeGreaterThanOrEqual(3);
  });
});
