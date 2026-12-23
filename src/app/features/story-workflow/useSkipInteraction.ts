import { useRef, useState } from 'react';
import { confirmDialog } from '@/app/lib/confirm';
import { aiStoryCreationService } from '@/app/services/aiStoryCreationService';

/** Bỏ một tương tác lúc nghe bị kẹt. Không hoàn tác được nên luôn hỏi lại trước. */
export function useSkipInteraction(storyId: number, onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const lock = useRef(false);
  const run = async (interactionId: number) => {
    if (lock.current) return;
    lock.current = true;
    try {
      if (!await confirmDialog('Bỏ tương tác này? Bé sẽ không gặp tương tác này khi nghe truyện và bạn không lấy lại được. Tranh, giọng đọc và các tương tác khác giữ nguyên.')) return;
      setBusy(true); setNote('');
      const response = await aiStoryCreationService.skipListeningInteraction(storyId, interactionId);
      setNote(response.success ? 'Đã bỏ tương tác. Hệ thống đang hoàn tất phần còn lại.' : response.message || 'Chưa bỏ được tương tác. Hãy tải lại rồi thử lần nữa.');
      onDone();
    } finally { lock.current = false; setBusy(false); }
  };
  return { busy, note, run };
}
