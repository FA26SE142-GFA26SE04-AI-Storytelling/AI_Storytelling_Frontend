import { describe, expect, it } from 'vitest';
import { detailedBackendMessage, viBackendMessage } from '@/app/lib/backendMessages';

describe('viBackendMessage', () => {
  it('đổi câu lẫn từ kỹ thuật sang câu tiếng Việt', () => {
    expect(viBackendMessage('StoryVersion không thuộc Story.')).toBe('Phiên bản không thuộc truyện này.');
  });

  it('đổi câu có giá trị động và giữ giá trị', () => {
    expect(viBackendMessage('Không tìm thấy Role với mã định danh [creator].')).toBe('Không tìm thấy vai trò này.');
    expect(viBackendMessage('Nội dung vượt Maximum Story Length 800 từ Safety Policy.')).toBe('Nội dung dài quá giới hạn 800 từ trong cài đặt an toàn.');
  });

  it('bỏ mã quy tắc BR/EV, giữ nguyên câu đã ổn', () => {
    expect(viBackendMessage('Đã có một đơn khiếu nại đang mở cho hồ sơ này (BR-AP03).')).toBe('Đã có một đơn khiếu nại đang mở cho hồ sơ này.');
    expect(viBackendMessage('Email không đúng định dạng.')).toBe('Email không đúng định dạng.');
    expect(viBackendMessage(undefined)).toBeUndefined();
  });
});

describe('detailedBackendMessage', () => {
  const generic = 'Dữ liệu đầu vào không hợp lệ.';

  it('thay câu chung bằng lý do cụ thể trong errors', () => {
    expect(detailedBackendMessage(generic, ['Bài học từ 2 đến 500 ký tự.'])).toBe('Bài học từ 2 đến 500 ký tự.');
  });

  it('nối nhiều lý do, bỏ câu trùng, câu chung và mã lỗi', () => {
    expect(detailedBackendMessage(generic, ['Bài học từ 2 đến 500 ký tự.', generic, 'SOME_CODE', 'Bối cảnh tối đa 300 ký tự.', 'Bài học từ 2 đến 500 ký tự.']))
      .toBe('Bài học từ 2 đến 500 ký tự. Bối cảnh tối đa 300 ký tự.');
  });

  it.each([[null], [undefined], [[]], [[' ', generic]], [['IDEA_REUSE_NOT_PERMITTED']]])('giữ câu chung khi errors không có lý do cụ thể: %j', (errors) => {
    expect(detailedBackendMessage(generic, errors)).toBe(generic);
  });

  it('không đổi message đã cụ thể', () => {
    expect(detailedBackendMessage('StoryVersion không thuộc Story.', ['Chi tiết khác.'])).toBe('Phiên bản không thuộc truyện này.');
  });
});

describe('thông báo thao tác do controller trả về', () => {
  it.each([
    ['Input đã được chấp nhận và đang chờ bàn giao Generate Outline.', 'Ý tưởng đã được chấp nhận. AI đang chuẩn bị viết dàn ý.'],
    ['Input bị chặn bởi Safety Policy.', 'Ý tưởng chưa phù hợp với quy tắc an toàn.'],
    ['Không thể hoàn tất kiểm tra input.', 'Không thể hoàn tất kiểm tra ý tưởng.'],
    ['Input đang được kiểm tra.', 'Ý tưởng đang được kiểm tra.'],
    ['Đã tạo phiên bản outline chỉnh sửa mới.', 'Đã lưu bản dàn ý mới.'],
    ['Đã ghi nhận yêu cầu regenerate outline.', 'Đã nhận yêu cầu viết lại dàn ý.'],
    ['Đã ghi nhận yêu cầu retry initial outline.', 'Đã nhận yêu cầu thử viết lại dàn ý.'],
    ['Outline đã được duyệt và đang chờ Phase 3.', 'Đã duyệt dàn ý. AI đang chuẩn bị viết truyện.'],
    ['Outline đã bị từ chối.', 'Đã từ chối dàn ý.'],
    ['Tạo learning artifacts thành công.', 'Đã tạo học liệu.'],
    ['Story đã được cập nhật.', 'Đã cập nhật truyện.'],
    ['Story review đã hoàn tất.', 'Đã duyệt xong nội dung truyện.'],
    ['Vocabulary review đã hoàn tất.', 'Đã duyệt xong từ vựng.'],
    ['Quiz review đã hoàn tất.', 'Đã duyệt xong câu đố.'],
    ['Story đã đủ điều kiện auto-publish và được chuyển sang trạng thái Approved.', 'Truyện đủ điều kiện duyệt tự động và đã được duyệt.'],
    ['Story giữ nguyên trạng thái ContentReview để review thủ công.', 'Truyện cần được duyệt thủ công.'],
    ['Story đã được phê duyệt.', 'Truyện đã được duyệt.'],
    ['Đã xác nhận nội dung và xếp hàng tạo media. Truyện chưa được duyệt công khai.', 'Đã xác nhận nội dung và đang chờ tạo tranh, giọng đọc. Truyện chưa được duyệt công khai.'],
    ['Đã xác nhận gói nội dung và xếp hàng media; chưa phát hành hoặc giao cho trẻ.', 'Đã xác nhận nội dung và đang chờ tạo tranh, giọng đọc. Truyện chưa được phát hành hoặc giao cho bé.'],
    ['Đã đưa tác vụ media vào hàng đợi xử lý lại.', 'Đã nhận yêu cầu tạo lại tranh và giọng đọc.'],
    ['Tổng hợp Business Report thành công.', 'Đã tổng hợp báo cáo kinh doanh.'],
    ['Publish Business Report thành công.', 'Đã công bố báo cáo kinh doanh.'],
    ['Tạo Content Category thành công.', 'Đã tạo thể loại.'],
    ['Cập nhật Content Category thành công.', 'Đã cập nhật thể loại.'],
    ['Xoá Content Category thành công.', 'Đã xoá thể loại.'],
    ['Tạo Learning Profile thành công.', 'Đã tạo hồ sơ học tập.'],
    ['Lưu Learning Profile thành công.', 'Đã lưu hồ sơ học tập.'],
    ['Xoá Learning Profile thành công.', 'Đã xoá hồ sơ học tập.'],
    ['Tạo Safety Policy thành công.', 'Đã tạo cài đặt an toàn.'],
    ['Lưu Safety Policy thành công.', 'Đã lưu cài đặt an toàn.'],
    ['Xoá Safety Policy thành công.', 'Đã xoá cài đặt an toàn.'],
  ])('%s', (raw, shown) => {
    expect(viBackendMessage(raw)).toBe(shown);
  });
});
