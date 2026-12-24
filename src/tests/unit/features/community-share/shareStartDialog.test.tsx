import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ShareStartDialog from '@/app/features/community-share/ShareStartDialog';
import { createHost } from '../../helpers/hookHost';
import { fail, ok, share } from './fixtures';

const api = vi.hoisted(() => ({ create: vi.fn(), list: vi.fn() }));
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), ...(await import('../../helpers/hookHost')).hooks }));
vi.mock('@/app/components/Dialog', () => ({ default: ({ children }: { children: unknown }) => children }));
vi.mock('@/app/services/parentCommunityService', () => ({ SHARE_EXISTS: 'COMMUNITY_SHARE_EXISTS', parentCommunityService: api }));

const RIGHTS = 'Tôi là tác giả hoặc có quyền chia sẻ truyện này, và đồng ý để kiểm duyệt viên xem truyện trước khi đăng';
let host: ReturnType<typeof createHost>;
const onCreated = vi.fn();
const open = () => { host = createHost(() => <ShareStartDialog story={{ id: 5, title: 'Ếch con', description: 'Mô tả' }} onClose={() => {}} onCreated={onCreated} />); };
const type = (label: string, value: string) => { host.input(label)!.onChange({ target: { value } }); host.render(); };
const tick = () => { (host.input(RIGHTS)!.onChange as unknown as (e: unknown) => void)({ target: { checked: true } }); host.render(); };
const submit = async () => { host.button('Tạo bản chia sẻ')!.onClick(); await host.settle(); await host.settle(); };

beforeEach(() => { vi.clearAllMocks(); open(); });
afterEach(() => host.unmount());

describe('ShareStartDialog', () => {
  it('khóa nút tạo khi thiếu nguồn hoặc quyền', () => {
    expect(host.button('Tạo bản chia sẻ')!.disabled).toBe(true);
    type('Nguồn nội dung', 'Tự viết');
    expect(host.button('Tạo bản chia sẻ')!.disabled).toBe(true);
    tick();
    expect(host.button('Tạo bản chia sẻ')!.disabled).toBe(false);
  });

  it('nói rõ bản chia sẻ không kèm tranh, giọng cũ và tốn 1 lượt AI', () => {
    expect(host.text()).toContain('Bản chia sẻ không kèm tranh và giọng đọc cũ. Tạo mới dùng 1 lượt AI của bạn.');
  });

  it('đã có bản chia sẻ thì mở đúng bản đó', async () => {
    api.create.mockResolvedValue(fail(409, 'Truyện này đã có bản chia sẻ.', ['COMMUNITY_SHARE_EXISTS']));
    api.list.mockResolvedValue(ok({ items: [share({ storyId: 88 })], totalCount: 1 }));
    type('Nguồn nội dung', 'Tự viết'); tick();
    await submit();
    expect(api.list).toHaveBeenCalledWith(1, 1, 5);
    expect(onCreated).toHaveBeenCalledWith(88);
  });

  it('thử lại sau lỗi mạng dùng cùng mã thao tác, sửa nội dung thì đổi mã', async () => {
    api.create.mockResolvedValue(fail(0, 'Mất mạng'));
    type('Nguồn nội dung', 'Tự viết'); tick();
    await submit(); await submit();
    type('Nguồn nội dung', 'Kể lại');
    await submit();
    const ids = api.create.mock.calls.map(([body]) => body.operationId);
    expect(ids[0]).toBe(ids[1]);
    expect(ids[2]).not.toBe(ids[0]);
    expect(host.text()).toContain('Mất mạng');
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('bấm hai lần chỉ tạo một bản', async () => {
    api.create.mockResolvedValue(ok(share()));
    type('Nguồn nội dung', 'Tự viết'); tick();
    const button = host.button('Tạo bản chia sẻ')!;
    button.onClick(); button.onClick();
    await host.settle();
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(onCreated).toHaveBeenCalledWith(70);
  });
});
