# Thẻ tóm tắt "Nhận tiền" cho nhà sáng tạo và phụ huynh — Kế hoạch Frontend

> **Thực thi:** theo `D:\University\Term9\SEP490\CLAUDE.md`, Codex code từng Task; Claude review diff và tự chạy test sau mỗi Task. Làm lần lượt Task 1 → 2 → 3, không song song.

**Goal:** Tác giả mở phần Nhận tiền là biết đang có bao nhiêu, còn thiếu bao nhiêu để được chi, và đã nhận bao nhiêu.

**Architecture:** Quy tắc nằm trong một file hàm thuần. Component `PayoutSummary` dùng các hàm đó và tự tải khoản chưa chốt từ API thu nhập đang có. `CreatorPayoutsTab` đặt thẻ này lên đầu cho cả hai vai; phụ huynh có thêm phần bảng thu gọn và thứ tự màn mới.

**Tech Stack:** Next.js 16, React 19, TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-26-author-payout-summary-design.md`

Mọi đường dẫn bên dưới tính từ `AI_Storytelling_Frontend/src/`. Mọi lệnh chạy trong thư mục đó.

## Global Constraints

- Chỉ sửa Frontend. Không sửa Backend, API, Mobile, màn admin, `CreatorPayoutTables.tsx`, `CreatorPayoutHistoryDialog.tsx` và `CreatorIncomeTab.tsx`.
- Đọc `AGENTS.md` và tài liệu Next.js liên quan trong `node_modules/next/dist/docs` trước khi code.
- Import bằng `@/app/...` hoặc `./`; gọi API chỉ qua `app/services`; màu và cỡ chữ chỉ dùng biến trong `styles/tokens.css`; component tối đa khoảng 250 dòng.
- Toàn bộ chữ hiển thị bằng tiếng Việt. Thẻ không có chữ "Creator" hay "nhà sáng tạo", vì phụ huynh cũng thấy thẻ này.
- Không cộng khoản chưa chốt vào số dư hoặc thanh tiến độ. Không ghi ngày nhận tiền dự kiến.
- Không đổi kỳ vọng của test cũ; test cũ hỏng thì dừng và báo. Không thêm package.
- Không commit, push, tạo branch hay worktree khi người dùng chưa yêu cầu.

## Review Focus

1. API lỗi mạng kiểu ném lỗi (promise bị reject), không chỉ `success: false`: khoản chưa chốt hiện "—", màn không vỡ (Task 2).
2. Khoản chưa chốt thật sự bằng 0: hiện "0 đ", không nhầm với lỗi "—" (Task 2).
3. Tác giả ở múi giờ khác, hoặc mở màn lúc rạng sáng ngày 1: khoảng ngày vẫn theo giờ Việt Nam (Task 2).
4. Số dư âm do dữ liệu bất thường: trạng thái "Chưa có số dư", thanh ở 0%, không có số "còn thiếu" vô lý (Task 1 và 2).
5. Backend cũ thiếu mức tối thiểu hoặc ngày chốt: không hiện "NaN" hay "undefined" (Task 1 và 2).

## File Structure

| Hành động | Đường dẫn | Trách nhiệm | Task |
|---|---|---|---|
| Create | `app/features/staff/payoutRules.ts` | Quy tắc trạng thái, tổng đã nhận, khoảng ngày chưa chốt | 1 |
| Create | `app/features/staff/PayoutSummary.tsx` | Thẻ tóm tắt | 2 |
| Modify | `app/styles/features/staff/creator-statistics/CreatorStatistics.css` | Style của thẻ và thanh tiến độ trong thẻ | 2, 3 |
| Modify | `app/features/staff/CreatorPayoutsTab.tsx` | Gắn thẻ, thêm prop `audience` | 3 |
| Modify | `app/features/community-share/ShareIncomeTab.tsx` | Thứ tự mới cho phụ huynh | 3 |
| Create | `tests/unit/staff/payoutRules.test.ts` | Test hàm thuần | 1 |
| Create | `tests/unit/staff/payoutSummary.test.tsx` | Test thẻ | 2 |
| Modify | `tests/unit/staff/creatorPayoutHold.test.tsx`, `tests/unit/features/community-share/shareIncomeTab.test.tsx` | Chỉ thêm ca mới | 3 |

(File quy tắc tên `payoutRules.ts`, không phải `payoutSummary.ts`, để không trùng tên với `PayoutSummary.tsx` trên Windows. Spec gộp hai file test mới làm một. Plan tách ra vì test thẻ phải mock React, test hàm thuần thì không.)

---

### Task 1: Quy tắc trạng thái và các con số

**Việc này làm gì (nói dễ hiểu):** Viết phần "bộ não" của thẻ: dựa vào số dư, mức chi tối thiểu và tài khoản nhận tiền để kết luận tác giả đang ở trạng thái nào. Phần này cũng cộng tổng tiền đã nhận và tính khoảng ngày chưa chốt. Task này chưa làm thay đổi gì trên màn hình.

**Cần thêm / còn thiếu:**
- `Đã có:` API `/creator-payouts/me` trả đủ số dư, mức tối thiểu, tài khoản, hạn tạm giữ và toàn bộ lịch sử chi.
- `Cần thêm:` năm trạng thái theo mục 5.1 của spec; tổng đã nhận không tính lần đã huỷ; khoảng ngày từ đầu tháng trước đến hôm nay.
- `Còn thiếu / ngoài phạm vi:` backend vẫn là nơi quyết định có chi được hay không; quy tắc ở đây chỉ để hiển thị.

**Files:**
- Create: `app/features/staff/payoutRules.ts`
- Test: `tests/unit/staff/payoutRules.test.ts`

**Interfaces:**
- Consumes: `CreatorPayoutOverview`, `CreatorPayout` từ `@/app/types/creatorAdmin`.
- Produces:

```ts
export type PayoutStateKey = 'empty' | 'saving' | 'noAccount' | 'held' | 'ready';

export type PayoutState = {
  key: PayoutStateKey;
  /** Mức tối thiểu; thiếu thì là 0. */
  minimum: number;
  /** Số còn thiếu; chỉ khác 0 khi key là 'saving'. */
  missing: number;
  /** Phần trăm 0–100, làm tròn xuống; null = không hiện thanh. */
  percent: number | null;
};

export function payoutState(
  data: Pick<CreatorPayoutOverview, 'balanceVnd' | 'payoutAccount'> & { minimumPayoutVnd?: number | null },
): PayoutState;

export function totalReceived(
  payouts: readonly Pick<CreatorPayout, 'status' | 'amountVnd'>[],
): { amount: number; times: number };

/** today dạng yyyy-MM-dd theo giờ Việt Nam. */
export function unclosedRange(today: string): { start: string; end: string };
```

- [ ] **Step 1: Viết test `tests/unit/staff/payoutRules.test.ts`**

```ts
const account = { bankName: 'A', accountNumber: '001234', accountHolderName: 'B', updatedAt: '2026-12-01T00:00:00Z' };
const held = { ...account, holdUntil: '2026-12-29T00:00:00Z' };

it.each([
  // [tên, số dư, mức tối thiểu, tài khoản, kết quả]
  ['chưa có số dư', 0, 100_000, account, { key: 'empty', minimum: 100_000, missing: 0, percent: 0 }],
  ['số dư âm', -500, 100_000, account, { key: 'empty', minimum: 100_000, missing: 0, percent: 0 }],
  ['đang tích luỹ', 65_000, 100_000, account, { key: 'saving', minimum: 100_000, missing: 35_000, percent: 65 }],
  ['thiếu 1 đồng không thành 100%', 99_999, 100_000, account, { key: 'saving', minimum: 100_000, missing: 1, percent: 99 }],
  ['thiếu tiền và thiếu tài khoản', 65_000, 100_000, null, { key: 'saving', minimum: 100_000, missing: 35_000, percent: 65 }],
  ['đủ tiền, thiếu tài khoản', 100_000, 100_000, null, { key: 'noAccount', minimum: 100_000, missing: 0, percent: null }],
  ['đang tạm giữ', 150_000, 100_000, held, { key: 'held', minimum: 100_000, missing: 0, percent: null }],
  ['đúng bằng mức tối thiểu', 100_000, 100_000, account, { key: 'ready', minimum: 100_000, missing: 0, percent: null }],
  ['không có mức tối thiểu', 1, 0, account, { key: 'ready', minimum: 0, missing: 0, percent: null }],
  ['API cũ thiếu mức tối thiểu, chưa có số dư', 0, undefined, null, { key: 'empty', minimum: 0, missing: 0, percent: null }],
] as const)('%s', (_name, balanceVnd, minimumPayoutVnd, payoutAccount, expected) => {
  expect(payoutState({ balanceVnd, minimumPayoutVnd, payoutAccount })).toEqual(expected);
});

it('tổng đã nhận bỏ lần đã huỷ', () => {
  expect(totalReceived([
    { status: 'Paid', amountVnd: 100_000 },
    { status: 'Cancelled', amountVnd: 70_000 },
    { status: 'Paid', amountVnd: 150_000 },
  ])).toEqual({ amount: 250_000, times: 2 });
  expect(totalReceived([])).toEqual({ amount: 0, times: 0 });
});

it.each([
  ['2026-12-26', '2026-11-01'],
  ['2027-01-05', '2026-12-01'],
])('khoảng chưa chốt tính từ đầu tháng trước (%s)', (today, start) => {
  expect(unclosedRange(today)).toEqual({ start, end: today });
});
```

- [ ] **Step 2: Chạy test, phải fail**

Run: `npx vitest run tests/unit/staff/payoutRules.test.ts`
Expected: FAIL vì chưa có module `payoutRules`.

- [ ] **Step 3: Viết ba hàm trong `app/features/staff/payoutRules.ts`** theo đúng chữ ký ở Interfaces.

`payoutState` xét lần lượt `empty` → `saving` → `noAccount` → `held` → `ready`. `unclosedRange` tách năm và tháng từ chuỗi, không dùng `new Date(today)` với giờ địa phương.

- [ ] **Step 4: Chạy lại lệnh ở Step 2**

Expected: PASS.

---

### Task 2: Thẻ tóm tắt

**Việc này làm gì (nói dễ hiểu):** Làm thẻ mà tác giả nhìn thấy: số dư, nhãn trạng thái, thanh tiến độ, khoản chưa chốt và tổng đã nhận. Khoản chưa chốt được tải riêng, nên nếu nó lỗi thì số dư vẫn hiện bình thường. Khi kỳ vừa được chốt, khoản này tải lại để tiền không bị hiện ở cả hai chỗ.

**Cần thêm / còn thiếu:**
- `Đã có:` thanh `Meter`, nhãn `.pill`, khung `.st-card`, hàm định dạng tiền, API `/CreatorStatistics/revenue`.
- `Cần thêm:` component thẻ; style của thẻ; luật CSS cho thanh tiến độ ở khu nhân viên, vì khu này không nạp `roadmap.css`.
- `Còn thiếu / ngoài phạm vi:` thẻ chưa được gắn vào màn nào (Task 3).

**Files:**
- Create: `app/features/staff/PayoutSummary.tsx`
- Modify: `app/styles/features/staff/creator-statistics/CreatorStatistics.css` (thêm ở cuối file)
- Test: `tests/unit/staff/payoutSummary.test.tsx`

**Interfaces:**
- Consumes: `payoutState`, `totalReceived`, `unclosedRange` (Task 1); `vnDate` từ `@/app/lib/readingRules`; `creatorStatisticsService.revenue(start, end, signal)`; `formatVnd` từ `@/app/services/creatorAdminService`; `fmt` từ `./ui`; `Meter` từ `@/app/components/Meter`.
- Produces: `export function PayoutSummary({ data }: { data: CreatorPayoutOverview })`

**Chữ hiển thị (dùng đúng nguyên văn):**

| `key` | Nhãn | Class nhãn | Câu giải thích |
|---|---|---|---|
| `empty` | Chưa có số dư | `pill draft` | Số dư tăng khi thu nhập của kỳ được chốt. |
| `saving` | Đang tích luỹ | `pill draft` | Còn {missing} nữa là đạt mức chi tối thiểu {minimum}. |
| `noAccount` | Thiếu thông tin nhận tiền | `pill draft` | Nhập thông tin nhận tiền để được chi trả. |
| `held` | Đang tạm giữ | `pill draft` | Thông tin nhận tiền vừa đổi. Lần chi được tạm giữ đến {fmt(holdUntil)}. |
| `ready` | Đủ điều kiện chi | `pill ok` | Chờ quản trị viên chuyển khoản. |

- Tiêu đề số chính: "Số dư hiện tại". Hai ô nhỏ: "Chưa chốt (ước tính)" và "Đã nhận".
- Đã nhận: `{tổng} · {n} lần`, hoặc "Chưa nhận lần nào".
- Chưa chốt: đang tải "…"; lỗi hoặc thiếu trường "—" kèm "Chưa tải được"; còn lại là số tiền.
- Câu cuối: "Thu nhập mỗi tháng được chốt vào số dư từ ngày {periodCloseDay} của tháng sau. Số tiền là số trước thuế." Khi `periodCloseDay` thiếu hoặc bằng 0 thì chỉ còn "Số tiền là số trước thuế."

- [ ] **Step 1: Viết test `tests/unit/staff/payoutSummary.test.tsx`**

Dùng `createHost` và cách mock React như `tests/unit/features/community-share/shareIncomeTab.test.tsx`. Mock `creatorStatisticsService.revenue` bằng `api.revenue`. Cố định giờ bằng `vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T03:00:00Z') })`, trả lại bằng `vi.useRealTimers()` trong `afterEach`.

`overview(over)` là fixture có số dư 65.000, mức tối thiểu 100.000, ngày chốt 8, tài khoản hợp lệ, `payouts: []`, `earnings: []`. `progress()` là `host.find((_, p) => p.role === 'progressbar')`.

Mỗi tên dưới đây là một test, các dòng bên trong là assertion bắt buộc:

```ts
it('hiện số dư, trạng thái, tiến độ và khoản chưa chốt', async () => {
  // revenue trả unclosedEstimatedEarningsVnd: 12_400
  expect(api.revenue).toHaveBeenCalledWith('2026-11-01', '2026-12-26', expect.any(AbortSignal));
  for (const text of ['65.000 đ', 'Đang tích luỹ', 'Còn 35.000 đ nữa là đạt mức chi tối thiểu 100.000 đ.',
    '65%', '12.400 đ', 'Chưa nhận lần nào', 'từ ngày 8 của tháng sau']) expect(host.text()).toContain(text);
  expect(progress()).toMatchObject({ 'aria-label': 'Tiến độ tới mức chi tối thiểu', 'aria-valuenow': 65_000, 'aria-valuemax': 100_000 });
});

it.each([
  [{ balanceVnd: 0 }, 'Chưa có số dư', 'Số dư tăng khi thu nhập của kỳ được chốt.', true],
  [{ balanceVnd: 120_000, payoutAccount: null }, 'Thiếu thông tin nhận tiền', 'Nhập thông tin nhận tiền để được chi trả.', false],
  [{ balanceVnd: 120_000, payoutAccount: held }, 'Đang tạm giữ', `Lần chi được tạm giữ đến ${fmt(held.holdUntil)}.`, false],
  [{ balanceVnd: 120_000 }, 'Đủ điều kiện chi', 'Chờ quản trị viên chuyển khoản.', false],
])('trạng thái %#', async (over, label, sentence, hasBar) => {
  expect(host.text()).toContain(label);
  expect(host.text()).toContain(sentence);
  expect(Boolean(progress())).toBe(hasBar);
  expect(host.text()).not.toMatch(/Creator|nhà sáng tạo/i);
});

it('số dư âm: thanh ở mức 0', async () => {
  // balanceVnd: -500
  expect(progress()).toMatchObject({ 'aria-valuenow': 0 });
  expect(host.text()).not.toContain('Còn ');
});

it('đã nhận không tính lần đã huỷ', async () => {
  // payouts: Paid 100.000, Cancelled 70.000, Paid 150.000
  expect(host.text()).toContain('250.000 đ · 2 lần');
});

it('đang tải hiện "…"', () => {
  // revenue trả promise chưa xong
  expect(host.text()).toContain('…');
});

it.each(['success: false', 'promise bị reject', 'thiếu trường unclosedEstimatedEarningsVnd'])(
  'khoản chưa chốt lỗi (%s) không ảnh hưởng số dư', async (kind) => {
    expect(host.text()).toContain('—');
    expect(host.text()).toContain('Chưa tải được');
    expect(host.text()).toContain('65.000 đ');
    expect(host.find((_, p) => p.role === 'alert')).toBeUndefined();
  });

it('khoản chưa chốt bằng 0 hiện "0 đ", không phải lỗi', async () => {
  // So cả nội dung thẻ: "65.000 đ" cũng chứa chuỗi "0 đ".
  expect(host.nodes().some((n) => n.props.children === '0 đ')).toBe(true);
  expect(host.text()).not.toContain('Chưa tải được');
});

it('tổng quan mới thì bỏ số cũ, tải lại và bỏ qua kết quả về muộn', async () => {
  // Lần 1 xong với 12_400. Đổi data sang đối tượng mới; lần 2 chưa trả lời.
  expect(host.text()).not.toContain('12.400 đ');
  expect(host.text()).toContain('…');
  // Đổi data lần nữa; lần 3 trả 3_000, sau đó lần 2 mới trả 9_999.
  expect(signalOfCall2.aborted).toBe(true);
  expect(host.text()).toContain('3.000 đ');
  expect(host.text()).not.toContain('9.999 đ');
});

it('khoảng ngày theo giờ Việt Nam lúc rạng sáng ngày 1', async () => {
  // now = 2026-12-31T18:00:00Z, tức 01:00 ngày 01/01/2027 ở Việt Nam
  expect(api.revenue).toHaveBeenCalledWith('2026-12-01', '2027-01-01', expect.any(AbortSignal));
});

it('API cũ thiếu mức tối thiểu và ngày chốt', async () => {
  // xoá minimumPayoutVnd và periodCloseDay khỏi fixture, số dư 65.000
  expect(host.text()).not.toMatch(/NaN|undefined|mức chi tối thiểu|được chốt vào số dư từ ngày/);
  expect(host.text()).toContain('Số tiền là số trước thuế.');
  expect(progress()).toBeUndefined();
});
```

- [ ] **Step 2: Chạy test, phải fail**

Run: `npx vitest run tests/unit/staff/payoutSummary.test.tsx`
Expected: FAIL vì chưa có `PayoutSummary`.

- [ ] **Step 3: Viết `PayoutSummary`**

- Khung ngoài: `<section className="st-card payout-summary" aria-label="Tóm tắt nhận tiền">`.
- Lưu kết quả kèm đối tượng `data` đã dùng để tải: `useState<{ source: CreatorPayoutOverview; value: number | null } | null>(null)`. Khi `result?.source !== data` thì hiện "…". Cách này bỏ số cũ ngay mà không cần đặt lại state trong effect.
- Một `useEffect` phụ thuộc `[data]`: gọi API với `unclosedRange(vnDate())`, cleanup thì `abort()`, và chỉ ghi kết quả khi `!ctrl.signal.aborted`. `value` là `null` khi lỗi hoặc thiếu trường.
- `Meter`: `value` = số dư chặn trong khoảng `0..minimum`, `max` = `minimum`, `text` = `${percent}%`. Chỉ dựng khi `percent !== null`.
- Mỗi câu phải là **một** chuỗi (template string), để chữ không bị tách thành nhiều nút.

- [ ] **Step 4: Thêm CSS ở cuối `CreatorStatistics.css`**

- `.payout-summary`: `padding: 16px`, xếp dọc, `gap: 12px`. Số dư dùng `--fs-3xl`.
- `.payout-summary-facts`: lưới 2 cột; `@media (max-width: 640px)` còn 1 cột.
- `.payout-summary .rm-progress`, `.payout-summary .rm-progress b`, `.payout-summary .rm-progress-bar`, `.payout-summary .rm-progress-bar i`: chép đúng giá trị các luật `.rm-progress*` tương ứng trong `styles/features/roadmap/roadmap.css`, dòng 31 và 59–62. Tắt `transition` khi `prefers-reduced-motion: reduce`.
- Không import `roadmap.css` vào `staffStyles.ts`.

- [ ] **Step 5: Chạy test và kiểm tra kiểu**

Run: `npx vitest run tests/unit/staff/payoutSummary.test.tsx tests/unit/staff/payoutRules.test.ts`
Expected: PASS.

Run: `npm run typecheck:strict`
Expected: không có lỗi.

---

### Task 3: Gắn thẻ vào màn của nhà sáng tạo và phụ huynh

**Việc này làm gì (nói dễ hiểu):** Đưa thẻ lên đầu phần Nhận tiền của cả hai vai. Nhà sáng tạo vẫn thấy các bảng lịch sử như cũ. Phụ huynh thấy phần tiền trước, thống kê sau, và các bảng lịch sử được thu gọn, bấm vào mới mở.

**Cần thêm / còn thiếu:**
- `Đã có:` `CreatorPayoutsTab` dùng chung cho hai vai; `CreatorPayoutTables` có sẵn prop `hideSummary`.
- `Cần thêm:` prop `audience`; phần thu gọn cho phụ huynh; thứ tự và tiêu đề mới ở tab Thu nhập của phụ huynh.
- `Còn thiếu / ngoài phạm vi:` phần tóm tắt cũ trong `CreatorPayoutTables` để lại, dọn khi làm màn admin; nút khiếu nại cần spec riêng.

**Files:**
- Modify: `app/features/staff/CreatorPayoutsTab.tsx`
- Modify: `app/features/community-share/ShareIncomeTab.tsx`
- Modify: `app/styles/features/staff/creator-statistics/CreatorStatistics.css`
- Test: `tests/unit/staff/creatorPayoutHold.test.tsx`, `tests/unit/features/community-share/shareIncomeTab.test.tsx`

**Interfaces:**
- Consumes: `PayoutSummary` (Task 2).
- Produces: `export function CreatorPayoutsTab({ audience = 'creator' }: { audience?: 'creator' | 'parent' } = {})`. Phải có `= {}` ở cuối vì test cũ gọi thẳng `CreatorPayoutsTab()` không tham số.

- [ ] **Step 1: Thêm ca mới, giữ nguyên mọi ca cũ**

Trong `creatorPayoutHold.test.tsx`:

```ts
it('nhà sáng tạo: có thẻ tóm tắt, bảng mở sẵn và không lặp số dư', async () => {
  const tree = await load(overview(account));
  expect(find(tree, (type) => type === PayoutSummary)).toBeDefined();
  expect(find(tree, (type) => type === 'details')).toBeUndefined();
  expect(find(tree, (type) => type === CreatorPayoutTables)).toMatchObject({ hideSummary: true });
});
```

Trong `shareIncomeTab.test.tsx`:

```ts
it('phụ huynh thấy phần nhận tiền trước, bảng chi tiết thu gọn sẵn', async () => {
  host = createHost(() => <ShareIncomeTab />);
  await settle();
  const headings = host.nodes().filter((n) => n.type === 'h3').map((n) => n.props.children);
  expect(headings.indexOf('Nhận tiền')).toBeGreaterThanOrEqual(0);
  expect(headings.indexOf('Thu nhập từ truyện chia sẻ')).toBeGreaterThan(headings.indexOf('Nhận tiền'));
  const details = host.find((type) => type === 'details');
  expect(details).toBeDefined();
  expect(details?.open).toBeFalsy();
  expect(host.text()).toContain('Lịch sử nhận tiền và các kỳ đã chốt');
});
```

- [ ] **Step 2: Chạy test, hai ca mới phải fail, ca cũ vẫn pass**

Run: `npx vitest run tests/unit/staff/creatorPayoutHold.test.tsx tests/unit/features/community-share/shareIncomeTab.test.tsx`
Expected: 2 failed, 12 passed.

- [ ] **Step 3: Sửa `CreatorPayoutsTab`**

- Đặt `<PayoutSummary data={data} />` ngay sau hai thông báo, trước thẻ Thông tin nhận tiền.
- Truyền `hideSummary` cho `CreatorPayoutTables`, giữ khung `st-card st-scroll`.
- `audience === 'parent'`: bọc khung bảng trong `<details className="payout-history"><summary>Lịch sử nhận tiền và các kỳ đã chốt</summary>…</details>`.
- Không thêm hook mới vào component này.

- [ ] **Step 4: Sửa `ShareIncomeTab`**

Thứ tự: `h3.sec-h` "Nhận tiền" → `<CreatorPayoutsTab audience="parent" />` → `h3.sec-h` "Thu nhập từ truyện chia sẻ" → `PeriodPicker` → `CreatorIncomeTab audience="parent"`.

- [ ] **Step 5: Thêm CSS cho `.payout-history > summary`** vào cuối `CreatorStatistics.css`: `cursor: pointer`, chữ đậm, `padding-block: 8px`. Giữ mũi tên và viền tiêu điểm mặc định của trình duyệt.

- [ ] **Step 6: Chạy toàn bộ kiểm tra**

```
npx vitest run tests/unit/staff tests/unit/features/community-share
npm test
npm run typecheck:strict
npm run lint
npm run build
```

Expected: tất cả pass. Lỗi có từ trước khi sửa thì ghi rõ là lỗi cũ, không tự sửa ngoài phạm vi.

- [ ] **Step 7: Kiểm bằng mắt (Claude làm khi review)**

Mở tab Nhận tiền của nhà sáng tạo và tab Thu nhập của phụ huynh. Xem theme sáng và tối, ở bề rộng 375px và desktop:
- Thanh tiến độ có hình ở **cả hai** khu.
- Không có số dư lặp lại; chữ và số không tràn khung.
- Mở được phần thu gọn bằng bàn phím.
- Popup "Thu nhập" của admin không đổi.
