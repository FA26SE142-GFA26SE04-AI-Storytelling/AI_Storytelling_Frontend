import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';
import type { CreatorDraft, ManualLearningPackage } from '@/app/types/creator';

vi.mock('react', async (original) => ({ ...await original<typeof import('react')>(), ...(await import('@/tests/unit/helpers/hookHost')).hooks }));
const api = vi.hoisted(() => ({ learningPackage: vi.fn() }));
vi.mock('@/app/services/creatorService', () => ({ creatorService: api }));
vi.mock('@/app/services/paymentService', () => ({ notifyCreatorQuotaChanged: vi.fn() }));
vi.mock('@/app/features/staff/CreatorContentCheck', () => ({ CreatorManualConfirmSection: () => null }));
import CreatorManualLearningPanel from '@/app/features/staff/CreatorManualLearningPanel';
import { trashCreditNote } from '@/app/features/staff/CreatorMyStories';

const pkg = (listening: Partial<ManualLearningPackage['listening']>): ManualLearningPackage => ({
  storyId: 4, versionId: 7, outputMode: 'learning', age: 8, readingLevel: 3,
  vocabulary: { items: [{ term: 'Thỏ', definition: 'Bạn thỏ' }] as ManualLearningPackage['vocabulary']['items'], valid: false },
  quiz: { items: [], valid: false },
  listening: {
    required: true, age: 8, plan: [{ targetAge: 8, type: 'SceneTitle', count: 1, zones: [] }], items: [], issues: [],
    shortfallReason: 'Muốn có tương tác “Đọc luân phiên”: hãy thêm thoại.', complete: false, ...listening,
  },
  readyToConfirm: false, blockingIssues: [],
});

describe('CreatorManualLearningPanel: nút tạo tương tác nghe', () => {
  let host: ReturnType<typeof createHost>;
  const open = async (data: ManualLearningPackage) => {
    api.learningPackage.mockResolvedValue({ ok: true, status: 200, message: '', data });
    const draft = { storyId: 4, selectedVersionId: 7, status: 'Draft', ageBand: '6-8', age: 8 } as CreatorDraft;
    const noop = () => {};
    host = createHost(() => <CreatorManualLearningPanel draft={draft} disabled={false} missing={[]} safetyPassed onReadyChange={noop} onWorkingChange={noop} onConfirmed={noop} />);
    await host.settle();
    host.button('Tương tác khi nghe 0')!.onClick();
    host.render();
  };
  afterEach(() => host?.unmount());

  it('truyện chỉ thiếu loại không làm được: vẫn bấm được và còn lời gợi ý', async () => {
    await open(pkg({ canGenerate: true }));
    expect(host.button('Sinh các loại còn thiếu (1)')?.disabled).toBe(false);
    expect(host.text()).toContain('Đọc luân phiên');
    expect(host.text()).toContain('học liệu còn khớp được giữ lại');
  });

  it('truyện quá ít đoạn: khoá nút', async () => {
    await open(pkg({ canGenerate: false }));
    expect(host.button('Sinh các loại còn thiếu (1)')?.disabled).toBe(true);
  });
});

describe('trashCreditNote', () => {
  const held = { hasBudget: true, budgetTokens: 1, usedTokens: 0, usedPercent: 0, exhausted: false, refundOnAbandon: false };

  it.each([
    ['truyện tự viết đã dùng AI', false, { success: true, data: held }, 'Lượt này sẽ không được hoàn lại.'],
    ['truyện tự viết chưa giữ lượt', false, { success: true, data: { ...held, hasBudget: false } }, null],
    ['truyện tự viết, tải lỗi', false, { success: false, data: null }, null],
    ['truyện AI, tải lỗi', true, { success: false, data: null }, 'Lượt này có thể không được hoàn lại.'],
  ] as const)('%s', (_name, ai, budget, expected) => expect(trashCreditNote(ai, budget)).toBe(expected));
});
