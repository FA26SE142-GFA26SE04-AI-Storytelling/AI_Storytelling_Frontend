import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ShareSubmitStep from '@/app/features/community-share/ShareSubmitStep';
import type { ParentSubmitQuota, PersonalInfoReport } from '@/app/types/parentCommunity';
import { createHost } from '../../helpers/hookHost';
import { draft, fail, ok, publication } from './fixtures';

const api = vi.hoisted(() => ({ personalInfo: vi.fn(), submit: vi.fn(), categories: vi.fn() }));
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), ...(await import('../../helpers/hookHost')).hooks }));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 1 } }) }));
vi.mock('@/app/features/created/CoverPickerDialog', () => ({ default: () => null }));
vi.mock('@/app/services/childProfileService', () => ({ childProfileService: { getContentCategories: api.categories } }));
vi.mock('@/app/services/parentCommunityService', () => ({ parentCommunityService: { personalInfo: api.personalInfo, submit: api.submit } }));
vi.mock('@/app/services/creatorPublicationService', () => ({ creatorPublicationService: { check: vi.fn() } }));

const CONSENT = 'Tôi đồng ý công khai truyện này cho mọi người trong thư viện cộng đồng';
const NAMES = 'Tôi đã xem các tên trên và vẫn muốn công khai';
const report = (over: Partial<PersonalInfoReport> = {}): PersonalInfoReport => ({ storyVersionId: 700, hasContactInfo: false, warnings: [], ...over });
const bong = [{ field: 'content' as const, start: 8, length: 4, text: 'Bống' }];
const state = { draft: draft(), publication: publication(), quota: { monthlyAllowance: 2, remaining: 2, resetsAt: '' } as ParentSubmitQuota | null };
const onSubmitted = vi.fn();
let host: ReturnType<typeof createHost>;
const open = async () => { host = createHost(() => <ShareSubmitStep {...state} onSubmitted={onSubmitted} />); await host.settle(); await host.settle(); };
const tick = (label: string) => { (host.input(label)!.onChange as unknown as (e: unknown) => void)({ target: { checked: true } }); host.render(); };
const checked = (label: string) => (host.input(label) as unknown as { checked: boolean }).checked;

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(state, { draft: draft(), publication: publication(), quota: { monthlyAllowance: 2, remaining: 2, resetsAt: '' } });
  api.categories.mockResolvedValue(ok([{ id: 3, displayName: 'Phiêu lưu', isActive: true }, { id: 4, displayName: 'Cũ', isActive: false }]));
  api.personalInfo.mockResolvedValue(ok(report()));
});
afterEach(() => host.unmount());

describe('ShareSubmitStep', () => {
  it('cần nhãn, bìa và đồng ý; nói rõ phải chờ duyệt', async () => {
    state.draft = draft({ coverImageUrl: null, genre: 'Lạ' });
    await open();
    expect(host.text()).toContain('Truyện chỉ xuất hiện trong thư viện sau khi kiểm duyệt viên duyệt.');
    expect(host.text()).toContain('Hãy chọn ảnh bìa.');
    state.draft = draft({ genre: 'Lạ' }); host.render();
    expect(host.text()).toContain('Hãy chọn ít nhất một nhãn nội dung.');
    host.unmount();
    state.draft = draft(); await open();
    expect(host.text()).toContain('Hãy tích ô đồng ý công khai.');
    expect(host.button('Gửi duyệt')!.disabled).toBe(true);
    expect(host.input(NAMES)).toBeUndefined();
    tick(CONSENT);
    expect(host.button('Gửi duyệt')!.disabled).toBe(false);
  });

  it('còn tên riêng thì cần xác nhận riêng; gửi một lần dù bấm hai lần', async () => {
    api.personalInfo.mockResolvedValue(ok(report({ warnings: bong })));
    api.submit.mockResolvedValue(ok({}));
    await open();
    tick(CONSENT);
    expect(host.button('Gửi duyệt')!.disabled).toBe(true);
    tick(NAMES);
    const send = host.button('Gửi duyệt')!;
    send.onClick(); send.onClick();
    await host.settle();
    expect(api.submit).toHaveBeenCalledTimes(1);
    expect(api.submit).toHaveBeenCalledWith(70, { storyVersionId: 700, contentCategoryIds: [3], consentToPublish: true, acknowledgePersonalInfo: true });
    expect(onSubmitted).toHaveBeenCalled();
  });

  it('phiên bản mới thì hai ô đồng ý trở về chưa tích', async () => {
    api.personalInfo.mockResolvedValue(ok(report({ warnings: bong })));
    await open();
    tick(CONSENT); tick(NAMES);
    api.personalInfo.mockResolvedValue(ok(report({ storyVersionId: 701, warnings: bong })));
    state.publication = publication({ versionId: 701 });
    host.render(); await host.settle(); await host.settle();
    expect([checked(CONSENT), checked(NAMES)]).toEqual([false, false]);
  });

  const buyLink = () => host.find((_, props) => props.href === '/app/account-payment');

  it('hết lượt thì báo ngày làm mới, khóa nút gửi và có lối tới gói bổ sung', async () => {
    state.quota = { monthlyAllowance: 2, remaining: 0, resetsAt: '2026-12-31T17:00:00Z' };
    await open();
    tick(CONSENT);
    expect(host.text()).toContain('Bạn đã hết lượt gửi duyệt. Hãy chờ đến 01/01/2027 hoặc mua thêm lượt.');
    expect(host.button('Gửi duyệt')!.disabled).toBe(true);
    expect(buyLink()?.children).toBe('Xem gói bổ sung');
  });

  it('còn lượt thì ghi phần mua thêm; còn lượt hoặc gửi lại miễn phí thì không có lối mua', async () => {
    state.quota = { monthlyAllowance: 2, remaining: 6, resetsAt: '', purchasedRemaining: 5, purchasedExpiresAt: '2027-03-26T05:00:00Z' };
    await open();
    expect(host.text()).toContain('Còn 6 lượt gửi duyệt, gồm 5 lượt mua thêm, sớm nhất hết hạn 26/03/2027');
    expect(buyLink()).toBeUndefined();
    host.unmount();
    state.quota = { monthlyAllowance: 2, remaining: 0, resetsAt: '' };
    state.publication = publication({ latestDecisionType: 'PublicStoryReview', latestDecisionStatus: 'ChangesRequested' });
    await open();
    expect(host.text()).toContain('Gửi lại không tốn lượt');
    expect(buyLink()).toBeUndefined();
  });

  it('giới thiệu chưa lưu thì chưa gửi được', async () => {
    host = createHost(() => <ShareSubmitStep {...state} unsaved onSubmitted={onSubmitted} />); await host.settle(); await host.settle();
    tick(CONSENT);
    expect(host.text()).toContain('Hãy lưu phần giới thiệu truyện trước khi gửi.');
    expect(host.button('Gửi duyệt')!.disabled).toBe(true);
  });

  it('phản hồi của phiên bản cũ về sau thì bỏ qua', async () => {
    let old!: (v: unknown) => void;
    api.personalInfo.mockReturnValueOnce(new Promise((r) => { old = r; }));
    await open();
    api.personalInfo.mockResolvedValue(ok(report({ storyVersionId: 701 })));
    state.publication = publication({ versionId: 701 });
    host.render(); await host.settle(); await host.settle();
    old(ok(report())); await host.settle(); await host.settle();
    tick(CONSENT);
    expect(host.button('Gửi duyệt')!.disabled).toBe(false);
  });

  it('có email hoặc số điện thoại thì không gửi được', async () => {
    api.personalInfo.mockResolvedValue(ok(report({ hasContactInfo: true })));
    await open(); tick(CONSENT);
    expect(host.button('Gửi duyệt')!.disabled).toBe(true);
    expect(host.text()).toContain('Truyện có email hoặc số điện thoại.');
  });

  it('hết lượt thì khóa, nhưng gửi lại sau khi bị yêu cầu sửa vẫn được', async () => {
    state.quota = { monthlyAllowance: 2, remaining: 0, resetsAt: '' };
    await open(); tick(CONSENT);
    expect(host.button('Gửi duyệt')!.disabled).toBe(true);
    state.publication = publication({ latestDecisionType: 'PublicStoryReview', latestDecisionStatus: 'ChangesRequested' });
    host.render();
    expect(host.text()).toContain('Gửi lại không tốn lượt');
    expect(host.button('Gửi duyệt')!.disabled).toBe(false);
    state.publication = publication({ latestDecisionType: 'PublicStoryReview', latestDecisionStatus: 'ChangesRequested', canResubmitWithdrawn: true });
    host.render();
    expect(host.button('Gửi duyệt')!.disabled).toBe(true);
  });

  it('còn góp ý chưa phản hồi thì chưa gửi được', async () => {
    state.publication = publication({ findingCount: 2, answeredFindingCount: 1 });
    await open(); tick(CONSENT);
    expect(host.text()).toContain('Hãy phản hồi đủ các mục');
  });

  it('backend từ chối 409 thì đọc lại thông tin riêng', async () => {
    api.submit.mockResolvedValue(fail(409, 'Cần xác nhận', ['PERSONAL_INFO_ACKNOWLEDGEMENT_REQUIRED']));
    await open(); tick(CONSENT);
    api.personalInfo.mockResolvedValue(ok(report({ warnings: bong })));
    host.button('Gửi duyệt')!.onClick();
    await host.settle(); await host.settle();
    expect(onSubmitted).not.toHaveBeenCalled();
    expect(host.input(NAMES)).toBeDefined();
  });
});
