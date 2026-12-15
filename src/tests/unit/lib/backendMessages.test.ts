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
