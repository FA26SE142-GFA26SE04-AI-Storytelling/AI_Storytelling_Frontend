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
/** Bằng AiIntentConsentPolicy.CurrentVersion của Backend; đổi nội dung bên dưới thì tăng cả hai.
 * "10 lượt" là mức cao nhất Admin đặt được (StorytellingSessionMemory.MaxTurnsPerSession). */
export const AI_INTENT_CONSENT_VERSION = 3;
export const AI_INTENT_CONSENT =
  "Khi bé hỏi Tale, câu hỏi dạng chữ (đã lọc thông tin cá nhân) và phần truyện bé đã nghe có thể được gửi đến Google Vertex AI để soạn câu trả lời bám sát truyện, rồi kiểm tra tự động trước khi đọc cho bé nghe. "
  + "Để hiểu câu hỏi nối tiếp, Taletale nhớ tạm tối đa 10 lượt gần nhất. Một lượt là một câu bé hỏi và câu Tale trả lời; đây là mức Tale nhớ, không phải số câu bé được hỏi. Phần nhớ này tự xóa khi kết thúc phiên đọc, sau 30 phút không hỏi thêm hoặc khi bạn tắt quyền này. "
  + "Taletale không lưu câu bé hỏi Tale vào nhật ký hay cơ sở dữ liệu. Google có thể giữ tạm dữ liệu tối đa 24 giờ để xử lý nhanh hơn, và có thể lưu câu hỏi lâu hơn để kiểm tra khi nghi có vi phạm chính sách sử dụng.";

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

/** Phụ huynh từng cho phép AI nhưng lời đồng ý không còn hiệu lực (nội dung xin phép đã đổi): AI đang tắt cho tới khi đồng ý lại. */
export function aiConsentNeedsRenewal(policy: SafetyPolicy | null | undefined): boolean {
  return !!policy?.aiIntentUnderstandingEnabled && !policy.effectiveAiIntentUnderstandingEnabled
    && !!policy.effectiveVoiceAnswersEnabled && !!policy.voiceConsentAt && !policy.consentOutdated;
}

/** Chỉ mô tả lựa chọn của bé, không nhận xét năng lực (ST-BR-16). Null = bé chưa chọn gì. */
export function childPreferenceSummary(policy: SafetyPolicy | null | undefined): string | null {
  const parts: string[] = [];
  const rate = policy?.childStorytellingPlaybackRate;
  if (rate != null) parts.push(`tốc độ kể ${rate.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 2 })}x`);
  if (policy?.childStorytellingConversationMuted) parts.push("đang tắt hội thoại");
  return parts.length ? parts.join(", ") : null;
}
