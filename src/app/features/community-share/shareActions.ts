import { confirmDialog } from '@/app/lib/confirm';
import { showToast } from '@/app/lib/toast';
import { creatorPublicationService } from '@/app/services/creatorPublicationService';

/** Rút yêu cầu duyệt sau khi xác nhận. Trả true khi đã gọi backend (kể cả lỗi: trạng thái có thể vừa đổi, nơi gọi tải lại). */
export async function withdrawShare(itemId: number): Promise<boolean> {
  if (!(await confirmDialog('Rút lại yêu cầu duyệt? Nội dung, tranh và giọng đọc được giữ nguyên, bạn có thể gửi lại khi sẵn sàng.'))) return false;
  const r = await creatorPublicationService.withdraw(itemId);
  showToast(r.success ? 'Đã rút yêu cầu duyệt.' : r.message, r.success ? 'ok' : 'err');
  return true;
}
