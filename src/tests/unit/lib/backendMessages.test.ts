import { describe, expect, it } from 'vitest';
import { viBackendMessage } from '@/app/lib/backendMessages';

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
