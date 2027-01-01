import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';
import type { FamilyAiStoryWorkspace, ParentPackage } from '@/app/services/parentPackageService';
import type { ChildProfile } from '@/app/types/childProfile';

vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  ...(await import('@/tests/unit/helpers/hookHost')).hooks,
  useMemo: (fn: () => unknown) => fn(),
}));

const svc = vi.hoisted(() => ({ getFamilyAiWorkspace: vi.fn() }));
const captured = vi.hoisted(() => ({
  familyPackagesProps: null as Record<string, unknown> | null,
  tabActions: null as unknown,
}));

vi.mock('@/app/services/parentPackageService', () => ({ parentPackageService: svc }));
vi.mock('@/app/features/story-workflow/tabActions', () => ({ useTabActions: () => captured.tabActions }));
vi.mock('@/app/features/review/StoryHistory', () => ({ default: () => <button>Lịch sử và so sánh</button> }));
vi.mock('@/app/features/studio/FamilyStoryTextEditor', () => ({
  default: ({ children }: { children: unknown }) => <div>{children as never}</div>,
}));
vi.mock('@/app/features/authoring/FamilyPackages', () => ({
  packagesBusy: (list: ParentPackage[]) => list.some((p) => p.status === 'Generating'),
  default: (props: Record<string, unknown>) => {
    captured.familyPackagesProps = props;
    return (
      <div data-packages>
        <span>{`canWrite=${String(props.canWrite)};canRevoke=${String(props.canRevoke)};reselect=${String(props.reselectMode)};view=${String(props.view)}`}</span>
      </div>
    );
  },
}));

import FamilyAiStoryReview from '@/app/features/studio/FamilyAiStoryReview';

const kids = [
  { id: 11, nickname: 'Na', status: 'Active' },
  { id: 12, nickname: 'Bin', status: 'Suspended' },
] as ChildProfile[];

const baseWorkspace = (over: Partial<FamilyAiStoryWorkspace> = {}): FamilyAiStoryWorkspace => ({
  storyId: 7,
  storyVersionId: 31,
  revisionToken: 'tok-1',
  title: 'Chuyến đi rừng',
  content: 'Đoạn một.\n\nĐoạn hai.',
  isFinalized: true,
  listeningRequired: false,
  childProfileIds: [11, 12],
  suitability: [
    { childProfileId: 11, age: 6, readingLevel: 1, issues: [], listeningTypes: [], listeningNote: null },
    { childProfileId: 12, age: null, readingLevel: null, issues: ['CHILD_NOT_ACTIVE'], listeningTypes: [], listeningNote: null },
  ],
  grants: [{ confirmationId: 50, childProfileId: 12 } as never],
  ...over,
});

describe('FamilyAiStoryReview', () => {
  let host: ReturnType<typeof createHost>;

  const mount = async (workspace: FamilyAiStoryWorkspace | null, error = '') => {
    svc.getFamilyAiWorkspace.mockResolvedValue(
      workspace ? { success: true, status: 200, message: '', data: workspace } : { success: false, status: 500, message: error, data: null },
    );
    host = createHost(() => <FamilyAiStoryReview storyId={7} kids={kids} />);
    for (let i = 0; i < 4; i++) await host.settle();
  };

  beforeEach(() => {
    vi.clearAllMocks();
    captured.familyPackagesProps = null;
    captured.tabActions = <button>Huỷ truyện</button>;
  });
  afterEach(() => host?.unmount());

  it('không khoá FamilyPackages hay nút thu hồi khi 1 bé bị lệch hồ sơ sau khi đã chốt', async () => {
    await mount(baseWorkspace());
    expect(host.text()).toContain('Hồ sơ bé không còn hoạt động');
    expect(host.button('Kiểm tra lại hồ sơ và nội dung')).toBeDefined();
    expect(captured.familyPackagesProps).toMatchObject({ canWrite: true, canRevoke: true });
    expect(host.text()).toContain('canWrite=true;canRevoke=true');
  });

  it('hiển thị nút điều khiển từ TabActions và nút Lịch sử phiên bản', async () => {
    await mount(baseWorkspace());
    expect(host.button('Huỷ truyện')).toBeDefined();
    expect(host.button('Lịch sử và so sánh')).toBeDefined();
  });

  it('hiển thị nút điều khiển từ TabActions ngay cả khi tải workspace lỗi', async () => {
    await mount(null, 'Lỗi máy chủ');
    expect(host.text()).toContain('Lỗi máy chủ');
    expect(host.button('Huỷ truyện')).toBeDefined();
  });

  it('chưa chốt và còn lỗi kiểm tra thì ẩn khung gói khi chưa có grant', async () => {
    const [na, bin] = baseWorkspace().suitability;
    await mount(baseWorkspace({ isFinalized: false, grants: [], suitability: [{ ...na, issues: ['STORY_TOO_LONG'] }, bin] }));
    expect(captured.familyPackagesProps).toBeNull();
    expect(host.button('Kiểm tra lại hồ sơ và nội dung')).toBeDefined();
  });

  it('chưa chốt mà có bé tạm dừng thì các bé còn lại vẫn tạo gói được', async () => {
    await mount(baseWorkspace({ isFinalized: false, grants: [] }));
    expect(captured.familyPackagesProps).toMatchObject({ canWrite: true });
    expect(host.text()).toContain('Hồ sơ bé không còn hoạt động');
    expect(host.button('Kiểm tra lại hồ sơ và nội dung')).toBeDefined();
  });

  it('không còn bé nào hoạt động thì ẩn khung gói', async () => {
    const bin = baseWorkspace().suitability[1];
    await mount(baseWorkspace({ isFinalized: false, grants: [], suitability: [{ ...bin, childProfileId: 11 }, bin] }));
    expect(captured.familyPackagesProps).toBeNull();
  });

  it('bật được chế độ Chọn lại thành phần gói khi đã có gói và thoát khi chuyển tab', async () => {
    await mount(baseWorkspace());
    const onList = captured.familyPackagesProps!.onList as (list: ParentPackage[]) => void;
    onList([{ packageId: 1, childProfileId: 11, status: 'Review' } as ParentPackage]);
    host.render();

    const reselectBtn = host.button('Chọn lại thành phần gói');
    expect(reselectBtn).toBeDefined();
    reselectBtn!.onClick();
    host.render();
    expect(captured.familyPackagesProps).toMatchObject({ reselectMode: true, view: 'choose' });

    host.button('Chốt và giao')!.onClick();
    host.render();
    expect(captured.familyPackagesProps).toMatchObject({ reselectMode: false, view: 'send' });
  });
});

import StudioControls from '@/app/features/studio/StudioControls';

vi.mock('@/app/features/story-workflow/useStoryAiBudget', () => ({
  useStoryAiBudget: () => ({ budget: null, failed: false }),
  creditNote: () => null,
}));
vi.mock('@/app/lib/motion', () => ({ usePop: () => ({ current: null }) }));

describe('StudioControls trên màn duyệt truyện nhóm bé', () => {
  let host: ReturnType<typeof createHost>;
  afterEach(() => host?.unmount());

  it('ẩn nút Duyệt bị vô hiệu khi hideApprove=true nhưng vẫn giữ Quay lại ý tưởng và Huỷ truyện', () => {
    host = createHost(() => (
      <StudioControls
        storyId={7}
        stage="review"
        valuesKnown={true}
        onEditIdea={() => {}}
        onRestart={async () => null}
        onLeave={() => {}}
        onStartNew={() => {}}
        approve={null}
        hideApprove={true}
      />
    ));

    expect(host.find((t, p) => t === 'button' && p['aria-label'] === 'Quay lại ý tưởng')).toBeDefined();
    expect(host.find((t, p) => t === 'button' && p['aria-label'] === 'Huỷ truyện và bắt đầu lại')).toBeDefined();
    expect(host.find((t, p) => t === 'button' && p['aria-label'] === 'Duyệt')).toBeUndefined();
  });
});
