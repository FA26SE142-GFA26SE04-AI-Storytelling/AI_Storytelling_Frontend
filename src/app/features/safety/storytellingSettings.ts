import type { SafetyPolicy, SetSafetyPolicyRequest, StorytellingVoiceInputMode } from "@/app/types/childProfile";

/** EP-07: cài đặt kể chuyện phụ huynh đặt (mục "Kể chuyện" trong An toàn). */
export type StorytellingSettings = {
  conversationEnabled: boolean;
  voiceInputMode: StorytellingVoiceInputMode;
  bedtimeMode: boolean;
};

export const VOICE_INPUT_MODES: { id: StorytellingVoiceInputMode; label: string; hint: string }[] = [
  { id: "WindowAndPushToTalk", label: "Trả lời lời mời và tự hỏi", hint: "Micro mở ngắn sau lời mời của người kể; bé cũng bấm được nút để hỏi" },
  { id: "WindowOnly", label: "Chỉ trả lời lời mời", hint: "Micro chỉ mở ngắn sau khi người kể mời bé nói" },
  { id: "PushToTalk", label: "Chỉ khi bé bấm nút", hint: "Micro chỉ mở khi bé tự bấm nút để hỏi" },
  { id: "HandsFree", label: "Rảnh tay (thử nghiệm)", hint: "Bé gọi “Tale ơi” hoặc “Kể chuyện ơi” rồi hỏi, không cần bấm nút. Micro tự mở khi bé vào đọc truyện; tiếng nói nghe được, kể cả của người ở gần, được gửi đến Google để nhận ra tên gọi rồi bỏ, không lưu" },
  { id: "Off", label: "Không dùng micro", hint: "Bé chỉ dùng các nút có sẵn để nói chuyện với người kể" },
];

export const AI_INTENT_LABEL = "Cho phép AI giúp hiểu câu hỏi của bé";
export const AI_INTENT_CONSENT_VERSION = 2;
export const AI_INTENT_CONSENT =
  "Câu hỏi của bé dưới dạng chữ đã lọc thông tin cá nhân có thể được gửi đến Google Vertex AI để chọn hoặc soạn câu trả lời ngắn bám sát phần truyện đã duyệt mà bé vừa nghe, rồi kiểm tra tự động trước khi đọc. Để hiểu câu hỏi nối tiếp, hệ thống chỉ giữ tạm tối đa 2 lượt hỏi–đáp gần nhất trong phiên đọc hiện tại, không lưu nhật ký hay cơ sở dữ liệu, và tự xóa khi kết thúc phiên, sau 30 phút không có lượt hỏi–đáp mới hoặc khi bạn tắt quyền này.";

const DEFAULTS: StorytellingSettings = { conversationEnabled: true, voiceInputMode: "WindowAndPushToTalk", bedtimeMode: false };

/** Thiếu trường (backend cũ hoặc chưa có cài đặt) hoặc giá trị lạ = mặc định. */
export function readStorytellingSettings(policy: SafetyPolicy | null | undefined): StorytellingSettings {
  const mode = VOICE_INPUT_MODES.find((m) => m.id === policy?.storytellingVoiceInputMode)?.id;
  return {
    conversationEnabled: policy?.storytellingConversationEnabled ?? DEFAULTS.conversationEnabled,
    voiceInputMode: mode ?? DEFAULTS.voiceInputMode,
    bedtimeMode: policy?.storytellingBedtimeMode ?? DEFAULTS.bedtimeMode,
  };
}

export function storytellingRequest(settings: StorytellingSettings, resetChildPreferences: boolean): Partial<SetSafetyPolicyRequest> {
  return {
    storytellingConversationEnabled: settings.conversationEnabled,
    storytellingVoiceInputMode: settings.voiceInputMode,
    storytellingBedtimeMode: settings.bedtimeMode,
    ...(resetChildPreferences ? { resetChildStorytellingPreferences: true } : {}),
  };
}

/** Chỉ mô tả lựa chọn của bé, không nhận xét năng lực (ST-BR-16). Null = bé chưa chọn gì. */
export function childPreferenceSummary(policy: SafetyPolicy | null | undefined): string | null {
  const parts: string[] = [];
  const rate = policy?.childStorytellingPlaybackRate;
  if (rate != null) parts.push(`tốc độ kể ${rate.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 2 })}x`);
  if (policy?.childStorytellingConversationMuted) parts.push("đang tắt hội thoại");
  return parts.length ? parts.join(", ") : null;
}
