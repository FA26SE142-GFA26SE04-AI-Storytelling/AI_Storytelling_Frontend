import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';

vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  ...(await import('@/tests/unit/helpers/hookHost')).hooks,
}));
const api = vi.hoisted(() => ({ getOutlineVersions: vi.fn(), getOutlineVersion: vi.fn() }));
vi.mock('@/app/services/aiStoryCreationService', () => ({ aiStoryCreationService: api }));
import OutlineHistory from '@/app/features/studio/OutlineHistory';

const VERSIONS = [
  { versionNo: 1, title: 'Bức tranh', opening: 'Mở một', development: 'Giữa một', ending: 'Kết một', lesson: null },
  { versionNo: 2, title: 'Bản đồ', opening: 'Mở hai', development: 'Giữa hai', ending: 'Kết hai', lesson: null },
];

describe('Lịch sử dàn ý', () => {
  let host: ReturnType<typeof createHost>;
  const click = async (name: string) => { host.button(name)!.onClick(); await host.settle(); };
  const expanded = () => host.nodes().filter((n) => n.type === 'button' && 'aria-expanded' in n.props).map((n) => n.props['aria-expanded']);

  beforeEach(async () => {
    vi.clearAllMocks();
    api.getOutlineVersions.mockResolvedValue({ success: true, data: VERSIONS });
    api.getOutlineVersion.mockImplementation(async (_: number, no: number) => ({ success: true, data: VERSIONS[no - 1] }));
    host = createHost(() => <OutlineHistory storyId={9} />);
    await click('Tải lịch sử dàn ý');
  });
  afterEach(() => host.unmount());

  it('bấm lại phiên bản đang mở thì đóng, không tải lại; bấm lần nữa thì mở ra', async () => {
    await click('V1 · Bức tranh');
    expect(host.text()).toContain('Mở một');
    expect(expanded()).toEqual([true, false]);

    await click('V1 · Bức tranh');
    expect(host.text()).not.toContain('Mở một');
    expect(host.text()).not.toContain('Bản lịch sử chỉ để xem.');
    expect(expanded()).toEqual([false, false]);
    expect(api.getOutlineVersion).toHaveBeenCalledTimes(1);

    await click('V1 · Bức tranh');
    expect(host.text()).toContain('Mở một');
  });

  it('bấm phiên bản khác thì chuyển sang bản đó', async () => {
    await click('V1 · Bức tranh');
    await click('V2 · Bản đồ');
    expect(host.text()).toContain('Mở hai');
    expect(host.text()).not.toContain('Mở một');
    expect(expanded()).toEqual([false, true]);
  });
});
