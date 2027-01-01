"use client";

import { useState } from "react";
import Frog from "@/app/components/brand/Frog";
import type { Stage, StatusSnapshot } from "./useStoryPipeline";
import { studioProgress } from "./studioProgress";
import { generationDisplayPhase, generationFailureMessage, OUTLINE_EDIT_FAILURE_MESSAGE, providerFailureMessage } from '@/app/features/story-workflow/storyGenerationFlow';
import { CreditFailureActions } from '@/app/features/story-workflow/CreditFailureActions';
import { retryRefused } from '@/app/features/story-workflow/generationSnapshot';
import type { ErrorSource } from '@/app/types/aiStory';
import { useRiseIn } from "@/app/lib/motion";

type Props = {
  stage: Stage;
  storyId?: number | null;
  snapshot: StatusSnapshot | null;
  message?: string | null;
  errorCode?: string | null;
  errorSource?: ErrorSource | null;
  timedOut?: boolean;
  onRetry?: () => void;
  /** Gọi API thử lại của backend cho bước AI vừa lỗi. */
  onRetryFailed?: () => Promise<{ success: boolean; message: string }>;
  onEdit?: () => void;
  /** Có khi nội dung bị chặn vì phần dàn ý người dùng tự sửa: mở lại dàn ý để sửa. */
  onEditOutline?: () => void;
  outputMode?: string;
};

export default function StageProgress({ stage, storyId = null, snapshot, message, errorCode, errorSource = null, timedOut, onRetry, onRetryFailed, onEdit, onEditOutline, outputMode }: Props) {
  const emptyRef = useRiseIn<HTMLDivElement>(":scope > *", [stage], { delay: 70 });
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  const retry = async () => {
    if (!onRetryFailed || providerFailureMessage(errorCode)) return;
    setRetrying(true);
    setRetryError(null);
    const r = await onRetryFailed();
    setRetrying(false);
    if (!r.success) setRetryError(r.message || "Chưa thử lại được.");
  };
  const progress = studioProgress(stage, snapshot, null, errorCode ?? null, outputMode,
    !!onEditOutline || !!errorCode && stage === "outline_wait" && retryRefused({ kind: "outline", code: errorCode, source: errorSource }));
  const providerError = providerFailureMessage(errorCode);
  // Khung thẻ và chú ếch đứng yên; chỉ phần chữ đổi theo bước mới hiện dần, nên không nháy cả thẻ.
  const textRef = useRiseIn<HTMLDivElement>(".pipe-text > *", [progress.current, progress.mode], { delay: 40, distance: 8 });
  if (stage === "brief") {
    return (
      <div ref={emptyRef} className="empty">
        <Frog size={120} />
        <b className="display">Bắt đầu một câu chuyện mới</b>
        <span>Nhập ý tưởng ở tab Yêu cầu. AI sẽ kiểm tra an toàn, viết dàn ý cho bạn duyệt, rồi mới viết truyện.</span>
      </div>
    );
  }
  if (stage === "moderation") {
    return (
      <div ref={emptyRef} className="empty">
        <Frog size={110} mood="think" />
        <b className="display">Đang được kiểm duyệt an toàn</b>
        <span>Truyện cần một kiểm duyệt viên xem thêm trước khi tới bước duyệt của bạn. Bạn có thể rời trang này, truyện sẽ vào hàng chờ duyệt khi xong.</span>
        {onRetry && <button className="btn btn-s" onClick={onRetry}>Kiểm tra lại</button>}
      </div>
    );
  }
  if (stage === "blocked" || stage === "stopped") {
    return (
      <div ref={emptyRef} className="empty">
        <Frog size={110} mood="think" />
        <b className="display">{stage === "stopped" ? "Truyện đã dừng" : "Ý tưởng chưa phù hợp"}</b>
        <span>{message || "Hệ thống không thể tiếp tục với ý tưởng này."}</span>
        {onEdit && <button className="btn btn-s" onClick={onEdit}>Sửa ý tưởng</button>}
        {onRetry && <button className="btn btn-p" onClick={onRetry}>Thử lại kiểm tra</button>}
      </div>
    );
  }
  // Chỉ bước dàn ý mới chờ phụ huynh ở đây; bước duyệt truyện có màn riêng (thẻ có thể thoáng thấy stage đó trong lúc Morph).
  const waitingUser = stage === "outline";
  const learning = stage === "generating" && generationDisplayPhase(snapshot?.generation ?? null) === "learning";
  return (
    <div className="pipe-inline">
      <div className="pipe-card pipe-now" aria-busy={progress.mode === 'run'}>
        <Frog size={96} mood={waitingUser ? "happy" : "think"} />
        <div ref={textRef} className="pipe-text">
          <h3 className="display">{waitingUser ? "Dàn ý đã sẵn sàng" : progress.caption}</h3>
          <p className="sub">{waitingUser ? "Mở tab Dàn ý để xem và duyệt, rồi AI sẽ viết truyện." : errorCode
            ? onEditOutline ? OUTLINE_EDIT_FAILURE_MESSAGE : generationFailureMessage(errorCode, errorSource)
            : learning ? 'Phần nào chưa đạt sẽ được hệ thống tự làm lại, bạn không cần bấm gì. Bạn có thể rời màn hình rồi quay lại sau.'
            : 'Đang chờ kết quả. Bạn có thể rời màn hình rồi quay lại kiểm tra.'}</p>
        </div>
        {errorCode && providerError && (
          <div className="notice err row" role="alert" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
            <span data-error-code={errorCode}>Cần quản trị viên xử lý trước khi tiếp tục.</span>
            {onRetry && <button className="btn btn-s" onClick={onRetry}>Kiểm tra lại trạng thái</button>}
          </div>
        )}
        {errorCode && !providerError && storyId !== null && (onRetryFailed || errorSource === "user") && (
          <div className="notice err" role="alert" data-inline-notice style={{ textAlign: "start" }} data-error-code={errorCode}>
            <CreditFailureActions storyId={storyId} source={errorSource} retrying={retrying} onRetry={onRetryFailed && retry} onEditOutline={onEditOutline} />
          </div>
        )}
        {retryError && <div className="notice err" role="alert">{retryError}</div>}
        {!errorCode && message && <div className="notice" role="status">{message}</div>}
        {providerError && <p className="sub">Kiểm tra trạng thái chỉ tải lại thông tin truyện, không gửi yêu cầu sinh AI mới. Sau khi khắc phục, quản trị viên cần cho chạy lại tác vụ.</p>}
        {timedOut && !errorCode && <div className="notice warn" role="status">Đã tạm dừng theo dõi tự động; chưa có kết luận tác vụ thất bại. <button className="link-btn" onClick={onRetry}>Kiểm tra lại</button></div>}
      </div>
    </div>
  );
}
