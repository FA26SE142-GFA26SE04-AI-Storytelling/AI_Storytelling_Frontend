import { expect, it } from 'vitest';
import { payoutState, totalReceived, unclosedRange } from '@/app/features/staff/payoutRules';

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
