import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';
import type { PackageComponents, ParentPackage } from '@/app/services/parentPackageService';
import type { ChildProfile } from '@/app/types/childProfile';

vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  ...(await import('@/tests/unit/helpers/hookHost')).hooks,
  useMemo: (fn: () => unknown) => fn(),
}));

const env = vi.hoisted(() => ({
  list: [] as ParentPackage[],
  reload: vi.fn(async () => {}),
}));
const svc = vi.hoisted(() => ({
  getFamilyAiWorkspace: vi.fn(),
  finalize: vi.fn(),
  create: vi.fn(),
  get: vi.fn(),
  revise: vi.fn(),
  revokePackageGrant: vi.fn(),
}));
const manualSvc = vi.hoisted(() => ({
  get: vi.fn(),
  revokeFamily: vi.fn(),
}));
const confirm = vi.hoisted(() => vi.fn(async () => true));
const toast = vi.hoisted(() => vi.fn());

vi.mock('@/app/features/authoring/useFamilyPackages', async (original) => ({
  ...await original<object>(),
  usePackageList: () => ({ list: env.list, retrying: false, reload: env.reload }),
}));
vi.mock('@/app/services/parentPackageService', () => ({ parentPackageService: svc }));
vi.mock('@/app/services/parentAuthoringService', () => ({ parentAuthoringService: manualSvc }));
vi.mock('@/app/lib/confirm', () => ({ confirmDialog: confirm }));
vi.mock('@/app/lib/toast', () => ({ showToast: toast }));

import FamilyPackages from '@/app/features/authoring/FamilyPackages';

const baseComponents = (over: Partial<PackageComponents> = {}): PackageComponents => ({
  vocabulary: true,
  quiz: true,
  listening: false,
  images: false,
  narration: false,
  conversation: false,
  ...over,
});

const makePkg = (childProfileId: number, over: Partial<ParentPackage> = {}): ParentPackage => ({
  packageId: 100 + childProfileId,
  storyId: 10,
  storyVersionId: 5,
  childProfileId,
  revision: 1,
  packageToken: `tok-${childProfileId}`,
  status: 'Review',
  components: baseComponents(),
  check: null,
  lastErrorCode: null,
  confirmedAt: null,
  componentStatus: {},
  vocabularyCount: 0,
  quizCount: 0,
  listeningCount: 0,
  ...over,
});

describe('FamilyPackages reselectMode cho truyện AI nhóm bé', () => {
  let host: ReturnType<typeof createHost>;

  beforeEach(() => {
    vi.clearAllMocks();
    env.list = [];
    svc.getFamilyAiWorkspace.mockResolvedValue({
      success: true,
      status: 200,
      message: '',
      data: {
        storyId: 10,
        storyVersionId: 5,
        revisionToken: 'ws-rev-2',
        title: 'Truyện chung',
        content: 'Nội dung',
        isFinalized: true,
        listeningRequired: false,
        childProfileIds: [1, 2, 3, 4],
        suitability: [],
        grants: [],
      },
    });
    svc.get.mockImplementation(async (_storyId: number, packageId: number) => ({
      success: true,
      status: 200,
      message: '',
      data: env.list.find((p) => p.packageId === packageId) ?? makePkg(1, { packageId }),
    }));
    svc.revise.mockResolvedValue({ success: true, status: 200, message: '', data: makePkg(1, { revision: 2 }) });
    svc.create.mockResolvedValue({ success: true, status: 202, message: '', data: [makePkg(3)] });
    svc.revokePackageGrant.mockResolvedValue({ success: true, status: 200, message: '', data: true });
  });
  afterEach(() => host?.unmount());

  it('dùng workspace revisionToken để revise bé 1, thêm bé 3, bỏ qua bé 4 không hoạt động và giữ nguyên bé 2 đã giao', async () => {
    const kids = [
      { id: 1, nickname: 'Bé An', status: 'Active' },
      { id: 2, nickname: 'Bé Bình', status: 'Suspended' },
      { id: 3, nickname: 'Bé Chi', status: 'Active' },
      { id: 4, nickname: 'Bé Dũng', status: 'Suspended' },
    ] as ChildProfile[];
    env.list = [
      makePkg(1, { status: 'Review' }),
      makePkg(2, { status: 'Confirmed' }),
      makePkg(4, { status: 'Stale', storyVersionId: 4 }),
    ];
    const onReload = vi.fn(async () => {});
    const onReselectDone = vi.fn();

    host = createHost(() => (
      <FamilyPackages
        view="choose"
        reselectMode={true}
        story={{ storyId: 10, selectedVersionId: 5, revisionToken: 'ws-rev-1' }}
        kids={kids}
        workflow={[]}
        canWrite={true}
        canRevoke={true}
        onReload={onReload}
        onReselectDone={onReselectDone}
        familyAi={{
          finalized: true,
          listeningRequired: false,
          grants: [{ confirmationId: 88, childProfileId: 2 } as never],
        }}
      />
    ));
    for (let i = 0; i < 3; i++) await host.settle();

    // Bé 4 không hoạt động hiện nhãn rõ ràng thay vì mời tạo gói mới.
    expect(host.text()).toContain('Hồ sơ bé không hoạt động');
    // Bật "Tranh" cho Bé An (nút đầu tiên mang chữ "Tranh" thuộc gói Bé An).
    host.button('Tranh')!.onClick();
    host.render();

    // Tích thêm Bé Chi trong mục Thêm bé nhận truyện.
    const checkbox = host.find((type, props) => type === 'input' && props.type === 'checkbox') as {
      onChange: (e: { target: { checked: boolean } }) => void;
    };
    checkbox.onChange({ target: { checked: true } });
    host.render();

    // Lưu cấu hình gói.
    host.button('Lưu cấu hình gói')!.onClick();
    for (let i = 0; i < 6; i++) await host.settle();

    expect(manualSvc.get).not.toHaveBeenCalled();
    expect(svc.getFamilyAiWorkspace).toHaveBeenCalledWith(10);
    expect(svc.revise).toHaveBeenCalledTimes(1);
    expect(svc.revise).toHaveBeenCalledWith(
      10,
      expect.objectContaining({ packageId: 101, childProfileId: 1 }),
      expect.objectContaining({ images: true }),
    );
    // Chỉ tạo gói cho Bé Chi (id 3), tuyệt đối không tạo gói cho Bé Dũng (id 4, Suspended + Stale).
    expect(svc.create).toHaveBeenCalledTimes(1);
    expect(svc.create).toHaveBeenCalledWith(
      10,
      expect.objectContaining({ revisionToken: 'ws-rev-2', baseVersionId: 5 }),
      [expect.objectContaining({ childProfileId: 3 })],
    );
    expect(onReselectDone).toHaveBeenCalledTimes(1);
  });

  it('khi listeningRequired=true thì khoá nút Tương tác khi nghe và Giọng đọc và hiện chú thích đúng', async () => {
    const kids = [{ id: 1, nickname: 'Bé An', status: 'Active' }] as ChildProfile[];
    env.list = [makePkg(1, { components: baseComponents({ listening: true, narration: true }) })];

    host = createHost(() => (
      <FamilyPackages
        view="choose"
        reselectMode={true}
        story={{ storyId: 10, selectedVersionId: 5, revisionToken: 'ws-rev-1' }}
        kids={kids}
        workflow={[]}
        canWrite={true}
        canRevoke={true}
        onReload={() => {}}
        familyAi={{ finalized: true, listeningRequired: true, grants: [] }}
      />
    ));
    for (let i = 0; i < 3; i++) await host.settle();

    expect(host.text()).toContain('Truyện nhóm bắt buộc giữ tương tác khi nghe và giọng đọc');
    expect(host.button('Tương tác khi nghe')?.disabled).toBe(true);
    expect(host.button('Giọng đọc')?.disabled).toBe(true);
    expect(host.button('Tranh')?.disabled).toBe(false);
  });

  it('vẫn thu hồi được quyền đọc từ form chọn lại khi canWrite=false và canRevoke=true', async () => {
    const kids = [{ id: 2, nickname: 'Bé Bình', status: 'Suspended' }] as ChildProfile[];
    env.list = [makePkg(2, { status: 'Confirmed' })];
    const onReload = vi.fn(async () => {});

    host = createHost(() => (
      <FamilyPackages
        view="choose"
        reselectMode={true}
        story={{ storyId: 10, selectedVersionId: 5, revisionToken: 'ws-rev-1' }}
        kids={kids}
        workflow={[]}
        canWrite={false}
        canRevoke={true}
        onReload={onReload}
        familyAi={{
          finalized: true,
          listeningRequired: false,
          grants: [{ confirmationId: 88, childProfileId: 2 } as never],
        }}
      />
    ));
    for (let i = 0; i < 3; i++) await host.settle();

    const revokeBtn = host.button('Thu hồi quyền đọc');
    expect(revokeBtn?.disabled).toBe(false);
    revokeBtn!.onClick();
    for (let i = 0; i < 5; i++) await host.settle();

    expect(svc.revokePackageGrant).toHaveBeenCalledWith(
      10,
      expect.objectContaining({ confirmationId: 88, revisionToken: 'ws-rev-1', baseVersionId: 5 }),
    );
    expect(manualSvc.revokeFamily).not.toHaveBeenCalled();
  });
});
