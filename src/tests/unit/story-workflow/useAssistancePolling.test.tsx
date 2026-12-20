import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Host giả lập vòng đời React hook trong môi trường Node (cùng cách với useOutlineExpansion.test.ts).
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

const api = vi.hoisted(() => ({
  create: vi.fn(), list: vi.fn(), get: vi.fn(), steps: vi.fn(), suggestions: vi.fn(), answer: vi.fn(),
  direction: vi.fn(), trial: vi.fn(), cancel: vi.fn(), close: vi.fn(),
}));
const user = vi.hoisted(() => ({ user: { id: 1 } }));

vi.mock("react", () => ({ useState: host.useState, useRef: host.useRef, useCallback: host.useCallback, useEffect: host.useEffect }));
vi.mock("@/app/services/parentAssistanceService", () => ({ parentAssistanceService: api }));
vi.mock("@/app/services/creatorAssistanceService", () => ({ creatorAssistanceService: api }));
vi.mock("@/app/context/AuthContext", () => ({ useAuth: () => user }));

import type * as B from "@/app/types/backendContracts";
import { useAssistance } from "@/app/features/story-workflow/useAssistance";

const running = { operationId: "op", stepId: 9, status: "Running", leaseExpiresAt: null };
const task = (patch: Partial<B.AssistanceTaskDto> = {}) =>
  ({ taskId: 5, storyId: 1, entryPoint: "ReviewDraft", status: "Open", taskRevision: 1, activeOperation: null, ...patch }) as B.AssistanceTaskDto;
const ok = <T,>(data: T, message = "") => ({ success: true, status: 200, message, data, errors: null });
const created = ok({ taskId: 5, taskRevision: 1, acceptedAnswerStepId: null });
const body = { operationId: "c-1" } as B.CreateAssistanceTaskRequest;

function renderHook<R>(hook: () => R) {
  const run = () => { host.begin(); const value = hook(); host.commit(); return value; };
  run();
  return { get current() { return run(); } };
}
/** Chạy đồng hồ giả theo từng nhịp hỏi lại (1,8 giây), dựng lại hook sau mỗi nhịp để effect mới được gắn. */
async function tick<R>(h: { current: R }, times = 1) {
  for (let i = 0; i < times; i++) { await vi.advanceTimersByTimeAsync(1800); void h.current; }
}

beforeEach(() => {
  vi.useFakeTimers();
  host.reset();
  Object.values(api).forEach((fn) => fn.mockReset());
  api.list.mockResolvedValue(ok({ items: [], pageIndex: 1, pageSize: 20, totalCount: 0 }));
  api.steps.mockResolvedValue(ok({ items: [], pageIndex: 1, pageSize: 20, totalCount: 0 }));
  api.create.mockResolvedValue(created);
});
afterEach(() => { host.reset(); vi.useRealTimers(); });

describe("useAssistance theo dõi lệnh AI đang chạy", () => {
  it("POST gợi ý không trả về nhưng GET thấy task xong thì nhả busy và hiện kết quả", async () => {
    api.suggestions.mockReturnValue(new Promise(() => {}));
    let calls = 0;
    api.get.mockImplementation(async () => (++calls <= 2
      ? ok(task({ taskRevision: 2, activeOperation: running }))
      : ok(task({ status: "ReviewReady", taskRevision: 3 }))));
    const h = renderHook(() => useAssistance("parent", 1));
    void h.current.requestSuggestions(body);
    await tick(h, 6);
    expect(h.current.task?.status).toBe("ReviewReady");
    expect(h.current.busy).toBe(false);
  });

  it("trước khi AI bắt đầu, task chưa có activeOperation: polling vẫn hỏi tiếp trong lúc lệnh còn treo", async () => {
    api.suggestions.mockReturnValue(new Promise(() => {}));
    api.get.mockResolvedValue(ok(task()));
    const h = renderHook(() => useAssistance("parent", 1));
    void h.current.requestSuggestions(body);
    await tick(h, 5);
    expect(api.get.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it("POST về sau khi GET đã thấy xong thì không ghi đè thông báo hay task", async () => {
    let resolve: (value: unknown) => void = () => {};
    api.suggestions.mockReturnValue(new Promise((r) => { resolve = r; }));
    let calls = 0;
    api.get.mockImplementation(async () => (++calls <= 1
      ? ok(task({ taskRevision: 2, activeOperation: running }))
      : ok(task({ status: "ReviewReady", taskRevision: 3 }))));
    const h = renderHook(() => useAssistance("parent", 1));
    void h.current.requestSuggestions(body);
    await tick(h, 4);
    expect(h.current.busy).toBe(false);
    resolve({ success: false, status: 409, message: "Phản hồi trễ", data: null, errors: ["INVALID_TASK_STATE"] });
    await tick(h, 2);
    expect(h.current.message).not.toBe("Phản hồi trễ");
    expect(h.current.task?.status).toBe("ReviewReady");
  });

  it("POST mất kết nối (status 0) rồi GET thấy task xong thì tự bỏ trạng thái chưa rõ", async () => {
    api.suggestions.mockResolvedValue({ success: false, status: 0, message: "Mất kết nối", data: null, errors: ["Network error"] });
    let calls = 0;
    api.get.mockImplementation(async () => (++calls <= 2
      ? ok(task({ taskRevision: 2, activeOperation: running }))
      : ok(task({ status: "ReviewReady", taskRevision: 3 }))));
    const h = renderHook(() => useAssistance("parent", 1));
    await h.current.requestSuggestions(body);
    expect(h.current.uncertain).toBe(true);
    await tick(h, 6);
    expect(h.current.uncertain).toBe(false);
    expect(h.current.task?.status).toBe("ReviewReady");
  });

  it("lỗi 4xx từ POST: ngừng hỏi lại và giữ thông báo lỗi", async () => {
    api.suggestions.mockResolvedValue({ success: false, status: 429, message: "Bạn gửi quá nhanh", data: null, errors: ["ASSISTANCE_RATE_LIMIT"] });
    api.get.mockResolvedValue(ok(task()));
    const h = renderHook(() => useAssistance("parent", 1));
    await h.current.requestSuggestions(body);
    await tick(h, 3);
    const settled = api.get.mock.calls.length;
    await tick(h, 5);
    expect(api.get.mock.calls.length).toBe(settled);
    expect(h.current.message).toBe("Bạn gửi quá nhanh");
    expect(h.current.busy).toBe(false);
  });
});
