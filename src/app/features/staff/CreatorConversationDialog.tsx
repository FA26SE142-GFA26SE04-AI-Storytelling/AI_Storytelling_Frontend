"use client";

import Dialog from "@/app/components/Dialog";
import StorytellingWorkspace from "@/app/features/studio/StorytellingWorkspace";
import { useStorytellingPackage } from "@/app/features/studio/useStorytellingPackage";

/** Duyệt gói hội thoại của truyện đã công khai: bước chuẩn bị truyện đã khóa nên mở riêng từ "Truyện của tôi". */
export default function CreatorConversationDialog({ storyId, title, onClose }: { storyId: number; title: string; onClose: () => void }) {
  const conversation = useStorytellingPackage({ storyId, disabled: false, autoLoad: true });
  return (
    <Dialog title={`Hội thoại với người kể · ${title}`} onClose={onClose} className="stw-dlg" closeOnBackdrop={false}>
      <p className="notice warn" data-inline-notice>
        Bé đang đọc được truyện này. Phần hội thoại chỉ đến với bé sau khi bạn nghe thử và xác nhận; kiểm duyệt viên không xem lại phần này.
      </p>
      <div className="stw-inline"><StorytellingWorkspace conversation={conversation} /></div>
    </Dialog>
  );
}
