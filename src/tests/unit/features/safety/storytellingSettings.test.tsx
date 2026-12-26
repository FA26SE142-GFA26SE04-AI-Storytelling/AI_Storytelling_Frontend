import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import StorytellingSettingsSection, { AiConsentRenewal } from "@/app/features/safety/StorytellingSettingsSection";
import {
  AI_INTENT_CONSENT,
  AI_INTENT_CONSENT_VERSION,
  AI_INTENT_LABEL,
  aiConsentNeedsRenewal,
  childPreferenceSummary,
  readStorytellingSettings,
  storytellingRequest,
} from "@/app/features/safety/storytellingSettings";

describe("storytelling settings", () => {
  it("falls back to defaults when the backend has no storytelling fields", () => {
    expect(readStorytellingSettings(null)).toEqual({
      conversationEnabled: true, voiceInputMode: "WindowAndPushToTalk", bedtimeMode: false,
    });
    expect(readStorytellingSettings({ storytellingVoiceInputMode: "Shout" } as never).voiceInputMode)
      .toBe("WindowAndPushToTalk");
  });

  it("keeps the experimental hands-free mode", () => {
    expect(readStorytellingSettings({ storytellingVoiceInputMode: "HandsFree" } as never).voiceInputMode).toBe("HandsFree");
  });

  it("reads saved parent settings", () => {
    expect(readStorytellingSettings({
      storytellingConversationEnabled: false, storytellingVoiceInputMode: "PushToTalk", storytellingBedtimeMode: true,
    } as never)).toEqual({ conversationEnabled: false, voiceInputMode: "PushToTalk", bedtimeMode: true });
  });

  it("sends the settings and only asks to reset child preferences when chosen", () => {
    const settings = { conversationEnabled: false, voiceInputMode: "Off" as const, bedtimeMode: true };
    expect(storytellingRequest(settings, false)).toEqual({
      storytellingConversationEnabled: false, storytellingVoiceInputMode: "Off", storytellingBedtimeMode: true,
    });
    expect(storytellingRequest(settings, true).resetChildStorytellingPreferences).toBe(true);
  });

  it("summarises what the child chose without judging it", () => {
    expect(childPreferenceSummary(null)).toBeNull();
    expect(childPreferenceSummary({ childStorytellingPlaybackRate: null, childStorytellingConversationMuted: false } as never)).toBeNull();
    expect(childPreferenceSummary({ childStorytellingPlaybackRate: 0.85, childStorytellingConversationMuted: true } as never))
      .toBe("tốc độ kể 0,85x, đang tắt hội thoại");
  });
});

describe("asking parents to accept the AI text again", () => {
  const old = {
    aiIntentUnderstandingEnabled: true, effectiveAiIntentUnderstandingEnabled: false,
    effectiveVoiceAnswersEnabled: true, voiceConsentAt: "2026-12-01T00:00:00Z", consentOutdated: false,
  };

  it("asks only parents who had allowed AI and whose consent no longer counts", () => {
    expect(AI_INTENT_CONSENT_VERSION).toBe(3);
    expect(aiConsentNeedsRenewal(old as never)).toBe(true);
    for (const change of [{ aiIntentUnderstandingEnabled: false }, { effectiveAiIntentUnderstandingEnabled: true },
      { effectiveVoiceAnswersEnabled: false }, { voiceConsentAt: null }, { consentOutdated: true }])
      expect(aiConsentNeedsRenewal({ ...old, ...change } as never), JSON.stringify(change)).toBe(false);
    expect(aiConsentNeedsRenewal(null)).toBe(false);
  });

  it("lets the owner accept or decline, and tells others who has to", () => {
    const show = (isOwner: boolean) => renderToStaticMarkup(<AiConsentRenewal isOwner={isOwner} disabled={false} onReview={() => {}} onDecline={() => {}} />);
    expect(show(true)).toContain("lời xin phép đã được viết lại");
    expect(show(true)).toContain("Xem và đồng ý");
    expect(show(true)).toContain("Không dùng AI");
    expect(show(false)).not.toContain("<button");
    expect(show(false)).toContain("Người quản lý chính cần đồng ý lại");
  });
});

describe("StorytellingSettingsSection", () => {
  const base = {
    value: { conversationEnabled: true, voiceInputMode: "WindowAndPushToTalk" as const, bedtimeMode: false },
    voiceOn: true, disabled: false, childSummary: "tốc độ kể 0,85x", resetPending: false,
    onChange: () => {}, onReset: () => {},
  };

  it("shows the voice mode choice only when voice answers are on", () => {
    expect(renderToStaticMarkup(<StorytellingSettingsSection {...base} />)).toContain("Bé nói với người kể bằng cách nào");
    const off = renderToStaticMarkup(<StorytellingSettingsSection {...base} voiceOn={false} />);
    expect(off).toContain("Bật trả lời bằng giọng nói để chọn");
  });

  it("locks every choice but keeps showing it while Tale is off for the whole system", () => {
    const html = renderToStaticMarkup(<StorytellingSettingsSection {...base} available={false} />);
    expect(html).toContain("Trợ lý kể chuyện đang tạm chưa hoạt động trên hệ thống");
    expect(html).toMatch(/aria-checked="true"[^>]*aria-label="Cho bé nói chuyện với người kể"/);
    const controls = html.match(/<(button|select)[^>]*>/g) ?? [];
    expect(controls.length).toBeGreaterThan(2);
    for (const control of controls) expect(control).toContain("disabled");
    for (const available of [true, undefined])
      expect(renderToStaticMarkup(<StorytellingSettingsSection {...base} available={available} />)).not.toContain("tạm chưa hoạt động");
  });

  it("shows the child's choices with a reset button, or the pending reset", () => {
    expect(renderToStaticMarkup(<StorytellingSettingsSection {...base} />)).toContain("Bé đang chọn: tốc độ kể 0,85x");
    expect(renderToStaticMarkup(<StorytellingSettingsSection {...base} resetPending />)).toContain("Sẽ đặt lại");
    expect(renderToStaticMarkup(<StorytellingSettingsSection {...base} childSummary={null} />)).not.toContain("Đặt lại");
  });

  it("discloses Vertex AI processing, automated verification, 10-turn session memory, and what Taletale and Google keep", () => {
    expect(AI_INTENT_LABEL).toBe("Cho phép AI giúp hiểu câu hỏi của bé");
    expect(AI_INTENT_CONSENT).toContain("Google Vertex AI");
    expect(AI_INTENT_CONSENT).toContain("kiểm tra tự động");
    expect(AI_INTENT_CONSENT).toContain("tối đa 10 lượt");
    expect(AI_INTENT_CONSENT).toContain("Một lượt là một câu bé hỏi và câu Tale trả lời");
    expect(AI_INTENT_CONSENT).toContain("Taletale không lưu câu bé hỏi Tale");
    // Không được hứa thay Google: Google giữ tạm và có thể lưu khi nghi có vi phạm.
    expect(AI_INTENT_CONSENT).toContain("Google có thể giữ tạm dữ liệu tối đa 24 giờ");
    expect(AI_INTENT_CONSENT).toContain("có thể lưu câu hỏi lâu hơn để kiểm tra");
    expect(AI_INTENT_CONSENT).toContain("tự xóa khi kết thúc phiên");
  });
});
