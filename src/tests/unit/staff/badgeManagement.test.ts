import { describe, expect, it } from 'vitest';
import { canOpenPage } from '@/app/features/staff/staffPageAccess';
import { badgeActions, badgeCodeFromName, badgeIconProblem } from '@/app/features/staff/BadgeManagement';
import { notificationText, staffNotificationAction } from '@/app/lib/notifications';
import type { AppNotification } from '@/app/types/progress';

const notice = (type: string, payload: object) =>
  ({ id: 1, type, payload: JSON.stringify(payload), isRead: false, createdAt: '2026-12-12T00:00:00Z' }) as unknown as AppNotification;

describe('trang Huy hiệu theo quyền', () => {
  it('Moderator cần badge.manage', () => {
    expect(canOpenPage('Moderator', 'badges', new Set(['badge.manage']))).toBe(true);
    expect(canOpenPage('Moderator', 'badges', new Set(['category.manage']))).toBe(false);
  });

  it('Admin cần badge.approve', () => {
    expect(canOpenPage('Administrator', 'badges', new Set(['badge.approve']))).toBe(true);
    expect(canOpenPage('Administrator', 'badges', new Set(['event.approve']))).toBe(false);
  });
});

describe('nút theo vai trò và trạng thái huy hiệu', () => {
  it('Moderator chỉ sửa, xoá và gửi duyệt bản nháp', () => {
    // Ảnh huy hiệu chọn ngay trong form Tạo/Sửa, không còn nút riêng trên thẻ.
    expect(badgeActions('Moderator', 'Draft')).toEqual(['edit', 'delete', 'submit']);
    expect(badgeActions('Moderator', 'PendingApproval')).toEqual([]);
    expect(badgeActions('Moderator', 'Active')).toEqual([]);
    expect(badgeActions('Moderator', 'Retired')).toEqual([]);
  });

  it('Admin duyệt hoặc từ chối bản chờ duyệt, ngừng huy hiệu đang dùng', () => {
    expect(badgeActions('Administrator', 'PendingApproval')).toEqual(['approve', 'reject']);
    expect(badgeActions('Administrator', 'Active')).toEqual(['retire']);
    expect(badgeActions('Administrator', 'Draft')).toEqual([]);
    expect(badgeActions('Administrator', 'Retired')).toEqual([]);
  });
});

describe('tự tạo mã huy hiệu từ tên tiếng Việt', () => {
  it('bỏ dấu, đổi đ thành D, viết hoa, nối bằng gạch dưới', () => {
    expect(badgeCodeFromName('Mọt sách')).toBe('MOT_SACH');
    expect(badgeCodeFromName('  Đọc 7 ngày liền!! ')).toBe('DOC_7_NGAY_LIEN');
    expect(badgeCodeFromName('Nhà vô địch câu hỏi')).toBe('NHA_VO_DICH_CAU_HOI');
  });

  it('tên quá ngắn hoặc toàn ký tự đặc biệt vẫn ra mã hợp lệ (3–100 ký tự)', () => {
    expect(badgeCodeFromName('A')).toMatch(/^[A-Z0-9_]{3,100}$/);
    expect(badgeCodeFromName('!!!')).toMatch(/^[A-Z0-9_]{3,100}$/);
    expect(badgeCodeFromName('Rất dài '.repeat(30))).toMatch(/^[A-Z0-9_]{3,100}$/);
  });

  it('thêm hậu tố số khi mã bị trùng mà vẫn trong 100 ký tự', () => {
    expect(badgeCodeFromName('Mọt sách', 2)).toBe('MOT_SACH_2');
    expect(badgeCodeFromName('Rất dài '.repeat(30), 3)).toMatch(/^[A-Z0-9_]{3,98}_3$/);
  });
});

describe('kiểm tra ảnh huy hiệu trước khi tải', () => {
  const file = (type: string, size: number) => ({ type, size }) as File;
  it('nhận JPG, PNG, WebP tới đúng 10 MB', () => {
    expect(badgeIconProblem(file('image/png', 10 * 1024 * 1024))).toBeNull();
    expect(badgeIconProblem(file('image/jpeg', 1))).toBeNull();
    expect(badgeIconProblem(file('image/webp', 5000))).toBeNull();
  });
  it('báo lỗi khi quá 10 MB hoặc sai định dạng', () => {
    expect(badgeIconProblem(file('image/png', 10 * 1024 * 1024 + 1))).toBe('Ảnh huy hiệu phải nhỏ hơn 10 MB.');
    expect(badgeIconProblem(file('image/gif', 100))).toBe('Ảnh huy hiệu chỉ nhận JPG, PNG hoặc WebP.');
    expect(badgeIconProblem(file('image/png', 0))).toBe('Ảnh huy hiệu phải nhỏ hơn 10 MB.');
  });
});

describe('thông báo huy hiệu', () => {
  it('Admin bấm "chờ duyệt" mở trang Huy hiệu ở đúng huy hiệu', () => {
    expect(staffNotificationAction(notice('BadgeApprovalRequested', { badgeId: 7, name: 'Mọt sách' }), 'Administrator'))
      .toEqual({ page: 'badges', query: { badgeId: 7 } });
  });

  it('Moderator bấm "đã duyệt / từ chối" mở trang Huy hiệu', () => {
    expect(staffNotificationAction(notice('BadgeApprovalDecided', { badgeId: 7, approved: false, reason: 'Ảnh mờ' }), 'Moderator'))
      .toEqual({ page: 'badges', query: { badgeId: 7 } });
  });

  it('câu thông báo nêu tên huy hiệu và lý do từ chối', () => {
    expect(notificationText(notice('BadgeApprovalRequested', { badgeId: 7, name: 'Mọt sách' }))).toContain('“Mọt sách”');
    const rejected = notificationText(notice('BadgeApprovalDecided', { badgeId: 7, name: 'Mọt sách', approved: false, reason: 'Ảnh mờ' }));
    expect(rejected).toContain('từ chối');
    expect(rejected).toContain('Ảnh mờ');
    // Lý do đã kết thúc bằng dấu câu thì không thêm dấu chấm thứ hai ("xoá.. Hãy sửa").
    const dotted = notificationText(notice('BadgeApprovalDecided', { badgeId: 7, name: 'Mọt sách', approved: false, reason: 'Ảnh mờ.' }));
    expect(dotted).toContain('Ảnh mờ. Hãy sửa');
    expect(dotted).not.toContain('..');
    expect(notificationText(notice('BadgeApprovalDecided', { badgeId: 7, name: 'Mọt sách', approved: true }))).toContain('đã được duyệt');
  });
});
