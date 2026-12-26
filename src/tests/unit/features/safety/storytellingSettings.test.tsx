import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import StorytellingSettingsSection from "@/app/features/safety/StorytellingSettingsSection";
import {
  AI_INTENT_CONSENT,
  AI_INTENT_LABEL,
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

  it("discloses Vertex AI processing, automated verification, 2-turn session memory, and zero-log deletion", () => {
    expect(AI_INTENT_LABEL).toBe("Cho phép AI giúp hiểu câu hỏi của bé");
    expect(AI_INTENT_CONSENT).toContain("Google Vertex AI");
    expect(AI_INTENT_CONSENT).toContain("kiểm tra tự động");
    expect(AI_INTENT_CONSENT).toContain("2 lượt");
    expect(AI_INTENT_CONSENT).toContain("không lưu nhật ký");
    expect(AI_INTENT_CONSENT).toContain("tự xóa khi kết thúc phiên");
  });
});
