"use client";
import { RotateCcw } from "lucide-react";
import { confirmDialog } from "@/app/lib/confirm";
import { VOICE_INPUT_MODES, type StorytellingSettings } from "./storytellingSettings";

type Props = {
  /** false: trợ lý chưa mở hoặc Admin đang tắt; lựa chọn đã lưu vẫn hiện nhưng không đổi được. */
  available?: boolean;
  value: StorytellingSettings;
  /** Giọng nói đã bật trong cài đặt an toàn; tắt thì không chọn được cách nói. */
  voiceOn: boolean;
  disabled: boolean;
  childSummary: string | null;
  resetPending: boolean;
  onChange: (next: StorytellingSettings) => void;
  onReset: () => void;
};

function Switch({ on, label, hint, disabled, onChange }: { on: boolean; label: string; hint: string; disabled: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="trow" title={hint}><span>{label}<small>{hint}</small></span>
      <button type="button" className={`tog${on ? " on" : ""}`} disabled={disabled} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} /></div>
  );
}

/** Nhắc phụ huynh đồng ý lại phần AI; chỉ người quản lý chính bấm được. */
export function AiConsentRenewal({ isOwner, disabled, onReview, onDecline }: { isOwner: boolean; disabled: boolean; onReview: () => void; onDecline: () => void }) {
  return (
    <div className="notice warn row" role="status" style={{ flexWrap: "wrap", marginBottom: 10 }}>
      <span className="grow">Tale đang tạm không dùng AI để trả lời bé, vì lời xin phép đã được viết lại cho rõ và đúng với cách Tale hoạt động. {isOwner ? "Bạn xem và chọn lại giúp nhé." : "Người quản lý chính cần đồng ý lại."}</span>
      {isOwner && <>
        <button type="button" className="btn btn-g" disabled={disabled} onClick={onDecline}>Không dùng AI</button>
        <button type="button" className="btn btn-p" disabled={disabled} onClick={onReview}>Xem và đồng ý</button>
      </>}
    </div>
  );
}

/** EP-07 — hội thoại với người kể, cách bé nói, chế độ trước giờ ngủ và sở thích bé đã chọn. */
export default function StorytellingSettingsSection({ available = true, value, voiceOn, disabled: locked, childSummary, resetPending, onChange, onReset }: Props) {
  const off = !value.conversationEnabled;
  const disabled = locked || !available;
  return (
    <>
    {!available && <p className="notice warn" role="status">Trợ lý kể chuyện đang tạm chưa hoạt động trên hệ thống. Lựa chọn của bạn vẫn được giữ.</p>}
    <div className="safety-feature-grid">
      <Switch on={value.conversationEnabled} disabled={disabled} label="Cho bé nói chuyện với người kể"
        hint="Bé hỏi nghĩa từ, nhờ kể lại, kể chậm hơn… trong lúc nghe truyện"
        onChange={(v) => onChange({ ...value, conversationEnabled: v })} />
      <div className="field" style={{ marginTop: 10 }}>
        <span className="lbl">Bé nói với người kể bằng cách nào</span>
        {voiceOn ? (
          <select className="inp" disabled={disabled || off} value={value.voiceInputMode} aria-label="Bé nói với người kể bằng cách nào"
            onChange={(e) => {
              const voiceInputMode = e.target.value as StorytellingSettings["voiceInputMode"];
              if (voiceInputMode !== "HandsFree") { onChange({ ...value, voiceInputMode }); return; }
              // Rảnh tay cần đồng ý riêng (ST-BR-15): micro tự mở suốt lúc bé đọc truyện, bé không phải bấm nút.
              void confirmDialog("Bật nghe rảnh tay cho bé? Mỗi khi bé vào đọc truyện, micro tự mở để bé gọi “Tale ơi” hoặc “Kể chuyện ơi” rồi hỏi, cho tới khi bé tắt hoặc rời truyện. Khi có tiếng nói, kể cả của người ở gần, đoạn đó được gửi đến Google để xem có gọi người kể không. Không gọi thì đoạn ghi bị bỏ, không lưu. Đây là tính năng thử nghiệm.")
                .then((ok) => { if (ok) onChange({ ...value, voiceInputMode }); });
            }}>
            {VOICE_INPUT_MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        ) : <small className="sub">Bật trả lời bằng giọng nói để chọn; hiện bé chỉ dùng các nút.</small>}
        {voiceOn && <small className="sub">{VOICE_INPUT_MODES.find((m) => m.id === value.voiceInputMode)?.hint}</small>}
      </div>
      <Switch on={value.bedtimeMode} disabled={disabled} label="Chế độ trước giờ ngủ"
        hint="Kể chậm hơn, người kể không mời bé nói, không dừng hỏi bài; bé vẫn tự hỏi được"
        onChange={(v) => onChange({ ...value, bedtimeMode: v })} />
      {childSummary && (
        <div className="row" style={{ marginTop: 10 }}>
          <small className="sub">{resetPending ? "Sẽ đặt lại lựa chọn của bé khi lưu." : `Bé đang chọn: ${childSummary}.`}</small>
          <span className="grow" />
          {!resetPending && <button type="button" className="btn btn-g" disabled={disabled} onClick={onReset}><RotateCcw className="ic" />Đặt lại</button>}
        </div>
      )}
    </div>
    </>
  );
}
