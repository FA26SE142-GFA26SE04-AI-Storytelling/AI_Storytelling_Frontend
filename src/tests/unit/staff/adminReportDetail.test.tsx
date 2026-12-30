import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import AdminReportDetail, { type ReportWithCreators } from '@/app/features/staff/AdminReportDetail';

vi.mock('@/app/lib/motion', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/app/lib/motion')>(),
  useRiseIn: () => null,
}));

const base = {
  id: 3, periodStart: '2026-12-01T00:00:00Z', periodEnd: '2026-12-31T00:00:00Z', status: 'Compiling', publishedAt: null,
  storiesGenerated: 52, storiesApproved: 40, storiesRejected: 4, readingSessionsCompleted: 41,
  isFinalized: false, awaitingEarningsClose: false, finalizedAt: null, dataAsOf: '2026-12-30T05:55:00Z',
  revenue: {
    totalRevenueVnd: 1414000, buyingParents: 3, creatorFundVnd: 30614, creditsGranted: 72, creditsUsed: 90,
    transactionsByStatus: { paid: 12, pending: 0, expired: 0, mismatchAmount: 0 },
  },
  accounts: { newAccounts: 5, totalParentAccounts: 17, childProfiles: 24, lockedOrDisabledAccounts: 0 },
  creators: { estimatedEarningsVnd: 28694, closedEarningsVnd: 0, unclosedEstimatedEarningsVnd: 28694, creators: [] },
} as unknown as ReportWithCreators;

const finalized = { ...base, isFinalized: true, finalizedAt: '2027-01-02T00:00:00Z' };
/** Chữ trên màn hình, bỏ thẻ HTML. */
const text = (over: Partial<ReportWithCreators> = {}, previous: Parameters<typeof AdminReportDetail>[0]['previous'] = null) =>
  renderToStaticMarkup(<AdminReportDetail report={{ ...base, ...over }} previous={previous} onPublish={async () => {}} />)
    .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('chi tiết báo cáo theo trạng thái', () => {
  it('kỳ chưa hết: nói rõ khi nào công bố được, không có nút Công bố', () => {
    const html = text();
    expect(html).toContain('Số liệu tạm tính. Công bố được sau khi tháng 12/2026 kết thúc và thu nhập tác giả đã chốt.');
    expect(html).not.toMatch(/ Công bố (?!được)/);
  });

  it('chờ chốt thu nhập: nói lý do, không có nút Công bố', () => {
    const html = text({ awaitingEarningsClose: true });
    expect(html).toContain('Tháng 12/2026 đã kết thúc, đang chờ chốt thu nhập tác giả.');
    expect(html).not.toContain('Công bố');
  });

  it('đã chốt, chưa công bố: có nút Công bố', () => {
    const html = text(finalized);
    expect(html).toContain('Số liệu đã chốt, sẵn sàng công bố.');
    expect(html).toContain(' Công bố ');
  });

  it('đã công bố: ghi ngày công bố, không còn nút', () => {
    const html = text({ ...finalized, status: 'Published', publishedAt: '2027-01-03T00:00:00Z' });
    expect(html).toContain('Đã công bố');
    expect(html).not.toContain('sẵn sàng công bố');
    expect(html).not.toContain(' Công bố ');
  });
});

describe('số liệu của báo cáo', () => {
  it('phân bổ truyện cộng đủ số truyện được tạo', () => {
    const html = text();
    expect(html).toContain('52 truyện AI được tạo');
    expect(html).toMatch(/40 đã duyệt/);
    expect(html).toMatch(/8 đang xử lý/);
    expect(html).toMatch(/4 bị từ chối/);
  });

  it('không có truyện thì không vẽ thanh', () => {
    const html = text({ storiesGenerated: 0, storiesApproved: 0, storiesRejected: 0 });
    expect(html).toContain('Chưa có truyện AI nào được tạo trong kỳ');
    expect(html).not.toContain('đang xử lý');
  });

  it('quỹ chưa chia bằng quỹ trừ phần tác giả nhận', () => {
    const html = text();
    expect(html).toContain('Tác giả nhận (dự kiến) 28.694 đ');
    expect(html).toContain('Quỹ chưa chia 1.920 đ');
  });

  it('thu nhập đã chốt hết thì không ghi dự kiến', () => {
    const creators = { ...base.creators!, closedEarningsVnd: 28694, unclosedEstimatedEarningsVnd: 0 };
    expect(text({ ...finalized, creators })).toContain('Tác giả nhận 28.694 đ');
  });

  it('lượt AI cấp và dùng là hai số riêng, không có thanh phần trăm', () => {
    const html = renderToStaticMarkup(<AdminReportDetail report={base} previous={null} onPublish={async () => {}} />);
    expect(html).not.toContain('role="progressbar"');
    expect(text()).toContain('Lượt AI cấp trong kỳ 72');
    expect(text()).toContain('Lượt AI dùng trong kỳ 90');
  });

  it('báo cáo cũ thiếu số liệu thì bỏ phần tương ứng, không ghi 0 đ', () => {
    const html = text({ ...finalized, revenue: null, accounts: null, creators: null });
    expect(html).not.toContain('Doanh thu ');
    expect(html).not.toContain(' 0 đ');
    expect(html).toContain('Lượt đọc hoàn thành');
    expect(html).toContain('được tạo trước khi hệ thống ghi doanh thu, tài khoản và tác giả');
  });
});

describe('so sánh với tháng trước', () => {
  const november = { ...finalized, id: 2, readingSessionsCompleted: 82 };

  it('có tháng liền trước thì hiện mức thay đổi', () => {
    const html = text(finalized, { label: 'tháng 11/2026', report: november });
    expect(html).toContain('so với tháng 11/2026');
    expect(html).toContain('▼ 50,0 %');
  });

  it('thiếu tháng liền trước thì nói rõ, không hiện mũi tên', () => {
    const html = text(finalized, { label: 'tháng 10/2026', report: null });
    expect(html).toContain('Chưa có báo cáo tháng 10/2026 để so sánh');
    expect(html).not.toMatch(/[▲▼]/);
  });
});
