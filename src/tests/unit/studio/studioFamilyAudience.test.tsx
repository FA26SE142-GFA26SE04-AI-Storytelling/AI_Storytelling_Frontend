import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';
import { readFamilyAiStory, writeFamilyAiStory } from '@/app/features/story-workflow/storyStudioSession';

vi.mock('react', async (original) => ({ ...await original<typeof import('react')>(), ...(await import('@/tests/unit/helpers/hookHost')).hooks }));
const mocks = vi.hoisted(() => ({ chooseChild: vi.fn(), getOutline: vi.fn(), pipeline: vi.fn() }));
const KIDS = [1, 2, 3].map((id) => ({ id, ownerUserId: 1, nickname: `Bé ${id}`, status: 'Active', ageBand: '6-8', age: 7 }));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 1 } }) }));
vi.mock('@/app/context/WorkspaceDataContext', () => ({ useWorkspaceData: () => ({ children: KIDS, reload: vi.fn() }) }));
vi.mock('@/app/lib/chooseChild', () => ({ chooseChild: mocks.chooseChild }));
vi.mock('@/app/features/children/useMyRole', () => ({ useMyRole: () => ({ can: () => true }) }));
vi.mock('@/app/lib/motion', async (original) => ({ ...await original<typeof import('@/app/lib/motion')>(), useRiseIn: () => ({ current: null }) }));
vi.mock('@/app/services/aiStoryCreationService', () => ({ aiStoryCreationService: { getOutline: mocks.getOutline } }));
vi.mock('@/app/features/staff/staffAccess', async (original) => ({ ...await original<typeof import('@/app/features/staff/staffAccess')>(), useAccessLookup: () => () => ({ state: 'Hidden' }) }));
vi.mock('@/app/features/story-workflow/useAiGenerationCapacity', () => ({ useAiGenerationCapacity: () => ({}) }));
vi.mock('@/app/features/studio/useSteppedProgress', () => ({ useSteppedProgress: (value: unknown) => value }));
vi.mock('@/app/features/studio/StudioSteps', () => ({ default: () => null }));
vi.mock('@/app/features/story-workflow/tabActions', () => ({ TabActions: { Provider: ({ value, children }: { value: ReactNode; children: ReactNode }) => <div>{value}{children}</div> } }));
vi.mock('@/app/features/studio/StudioControls', () => ({ default: ({ onStartNew }: { onStartNew: () => void }) => <button onClick={onStartNew}>Truyện mới</button> }));
vi.mock('@/app/features/studio/StudioPlan', () => ({
  default: ({ kidName, onChangeKid }: { kidName: string; onChangeKid?: () => void }) => <div><p>{`Đang tạo cho ${kidName}`}</p>{onChangeKid && <button onClick={onChangeKid}>Đổi bé</button>}</div>,
}));
vi.mock('@/app/features/studio/useStoryPipeline', () => ({
  useMediaProgress: () => ({ data: null }),
  useStoryPipeline: (...args: unknown[]) => { mocks.pipeline(...args); return { stage: 'brief', storyId: null, snapshot: null, errorCode: null, flow: {}, resumed: false }; },
}));
import StudioWorkspace from '@/app/features/studio/StudioWorkspace';
import FamilyAudiencePicker from '@/app/features/studio/FamilyAudiencePicker';

describe('Tạo truyện cho nhiều bé', () => {
  let host: ReturnType<typeof createHost>;
  const mount = () => { host = createHost(() => <StudioWorkspace go={() => {}} resumeStoryId={null} />); };
  const click = async (name: string) => { host.button(name)!.onClick(); await host.settle(); host.render(); };
  const pickGroup = async (...names: string[]) => {
    for (const name of names) {
      const row = host.nodes().filter((node) => node.type === 'label').findIndex((node) => JSON.stringify(node.props).includes(name));
      (host.nodes().filter((node) => node.type === 'input')[row].props.onChange as (e: unknown) => void)({ currentTarget: { checked: true } });
      host.render();
    }
    await click('Tiếp tục');
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.chooseChild.mockResolvedValue(null);
    const values = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value), removeItem: (key: string) => values.delete(key),
    });
    vi.stubGlobal('window', { history: { replaceState: vi.fn() }, location: { href: 'http://localhost/app/studio' } });
  });
  afterEach(() => { host.unmount(); vi.unstubAllGlobals(); });

  it('đã chọn nhóm vẫn đổi được về một bé', async () => {
    mount();
    await click('Tạo truyện cho nhiều bé');
    await pickGroup('Bé 1', 'Bé 2');
    expect(host.text()).toContain('Đang tạo cho Bé 1, Bé 2');

    await click('Đổi bé');
    // Đóng hộp chọn mà chưa chọn bé nào thì vẫn ở màn chọn nhóm.
    await click('Tạo cho một bé');
    expect(host.text()).toContain('Chọn ít nhất hai bé');

    mocks.chooseChild.mockResolvedValue(KIDS[2]);
    await click('Tạo cho một bé');
    expect(host.text()).toContain('Đang tạo cho Bé 3');
    expect(mocks.pipeline.mock.lastCall![1]).toBe(3);
    expect(mocks.pipeline.mock.lastCall![5]).toBeUndefined();
  });

  it('quay lại trang thì mời mở tiếp truyện chung, không hỏi chọn bé như chưa có gì', async () => {
    writeFamilyAiStory(1, 30);
    mocks.getOutline.mockResolvedValue({ success: true, message: '', data: { childProfileId: null, familyChildProfileIds: [1, 2] } });
    mount();
    await host.settle();
    expect(mocks.chooseChild).not.toHaveBeenCalled();

    await click('Mở tiếp truyện chung vừa làm');
    await host.settle();
    expect(mocks.getOutline).toHaveBeenCalledWith(30);
    expect(host.text()).toContain('Đang tạo cho Bé 1, Bé 2');
    expect(mocks.pipeline.mock.lastCall![4]).toBe(30);
  });

  it('truyện chung không còn thì quên đi và trở về màn chọn bé', async () => {
    writeFamilyAiStory(1, 30);
    mocks.getOutline.mockResolvedValue({ success: false, status: 404, message: 'Không tìm thấy truyện.', data: null });
    mount();
    await click('Mở tiếp truyện chung vừa làm');
    await host.settle();
    expect(readFamilyAiStory(1)).toBeNull();
    expect(host.text()).toContain('Tạo truyện cho bé nào?');
    expect(host.button('Mở tiếp truyện chung vừa làm')).toBeUndefined();
  });

  it('máy chủ lỗi lúc mở lại thì báo lỗi kèm Thử lại, không mở như truyện của một bé', async () => {
    writeFamilyAiStory(1, 30);
    mocks.getOutline.mockResolvedValueOnce({ success: false, status: 0, message: 'Không kết nối được máy chủ.', data: null });
    mount();
    await click('Mở tiếp truyện chung vừa làm');
    await host.settle();
    expect(host.text()).toContain('Không kết nối được máy chủ.');
    expect(mocks.pipeline).not.toHaveBeenCalled();
    expect(readFamilyAiStory(1)).toBe(30);

    mocks.getOutline.mockResolvedValue({ success: true, message: '', data: { childProfileId: null, familyChildProfileIds: [1, 2] } });
    await click('Thử lại');
    await host.settle();
    expect(host.text()).toContain('Đang tạo cho Bé 1, Bé 2');
  });

  it('làm truyện mới từ nhóm cũ thì bỏ bé đã tạm dừng', async () => {
    writeFamilyAiStory(1, 30);
    mocks.getOutline.mockResolvedValue({ success: true, message: '', data: { childProfileId: null, familyChildProfileIds: [1, 2, 3] } });
    KIDS[2].status = 'Suspended';
    try {
      mount();
      await click('Mở tiếp truyện chung vừa làm');
      await host.settle();
      await click('Truyện mới');
      expect(mocks.pipeline.mock.lastCall![4]).toBeNull();
      expect(mocks.pipeline.mock.lastCall![5]).toEqual([1, 2]);
    } finally { KIDS[2].status = 'Active'; }
  });

  it('màn chọn bé không giữ bé đã tạm dừng của nhóm cũ', () => {
    const onConfirm = vi.fn();
    host = createHost(() => <FamilyAudiencePicker kids={KIDS.slice(0, 2) as never} selected={[1, 2, 3]} onConfirm={onConfirm} onBack={() => {}} onChooseOne={() => {}} />);
    host.button('Tiếp tục')!.onClick();
    expect(onConfirm).toHaveBeenCalledWith([1, 2]);
  });

  it('chưa có truyện chung nào thì vẫn hỏi chọn bé ngay như trước', async () => {
    mount();
    await host.settle();
    expect(mocks.chooseChild).toHaveBeenCalledTimes(1);
  });
});
