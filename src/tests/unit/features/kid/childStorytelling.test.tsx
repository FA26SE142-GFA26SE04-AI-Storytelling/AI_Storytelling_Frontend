import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import KidStorytellingBar, { toStorytellingTurnResponse, type KidStorytellingBarProps } from "@/app/features/kid/KidStorytellingBar";
import { childReadingService } from "@/app/services/childReadingService";

const baseProps: KidStorytellingBarProps = {
  phase: "narrating",
  initiator: null,
  promptText: "",
  responseText: "",
  voiceOn: false,
  recorderState: "idle",
  recorderSeconds: 0,
  hasVocabulary: false,
  playbackRate: 1,
  onSelectIntent: () => {},
  onStartVoice: () => {},
  onStopVoice: () => {},
  onResume: () => {},
  onDismissResponse: () => {},
};

const renderBar = (overrides: Partial<KidStorytellingBarProps>) =>
  renderToStaticMarkup(<KidStorytellingBar {...baseProps} {...overrides} />);

describe("KidStorytellingBar & turn response mapping", () => {
  it("renders nothing while narrating without an active response and shows response banner when present", () => {
    expect(renderBar({})).toBe("");

    const html = renderBar({ responseText: "Mình sẽ kể chậm lại một chút.", playbackRate: 0.85 });
    expect(html).toContain("Mình sẽ kể chậm lại một chút.");
    expect(html).toContain("Tốc độ 0.85x");
    expect(html).toContain("Đóng phản hồi");
  });

  it("renders proactive storyteller choices and keeps mic controls hidden when child.voice is disabled (ST-TC-17, ST-TC-28)", () => {
    const html = renderBar({
      phase: "listening",
      initiator: "STORYTELLER",
      promptText: "Đoạn này thú vị không em?",
      voiceOn: false,
    });

    expect(html).toContain("Kể tiếp đi");
    expect(html).toContain("Hơi sợ một chút");
    expect(html).toContain("Kể chậm lại");
    expect(html).toContain("Kể lại đoạn này");
    expect(html).toContain("Không, kể tiếp");
    expect(html).toContain("Bỏ qua");
    expect(html).not.toContain("Gửi lời nói");
  });

  it("shows only the answers the storyteller cue accepts and hides Skip when the cue is not skippable", () => {
    const html = renderBar({
      phase: "listening",
      initiator: "STORYTELLER",
      acceptedIntents: ["AGREE", "DECLINE"],
      skippable: false,
    });

    expect(html).toContain("Kể tiếp đi");
    expect(html).toContain("Không, kể tiếp");
    expect(html).not.toContain("Hơi sợ một chút");
    expect(html).not.toContain("Kể chậm lại");
    expect(html).not.toContain("Bỏ qua");
  });

  it("sends DECLINE when the child taps the decline answer", () => {
    const onSelectIntent = vi.fn();
    const element = KidStorytellingBar({ ...baseProps, phase: "listening", initiator: "STORYTELLER", onSelectIntent });
    const buttons: { props: { children: unknown; onClick: () => void } }[] = [];
    const walk = (node: unknown) => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) { node.forEach(walk); return; }
      const el = node as { type?: unknown; props?: { children?: unknown; onClick?: () => void } };
      if (el.type === "button" && el.props) buttons.push(el as never);
      walk(el.props?.children);
    };
    walk(element);
    const text = (children: unknown): string => Array.isArray(children) ? children.map(text).join("") : typeof children === "string" ? children : "";
    buttons.find((b) => text(b.props.children).includes("Không, kể tiếp"))!.props.onClick();
    expect(onSelectIntent).toHaveBeenCalledWith("DECLINE");
  });

  it("renders child-initiated chips, vocabulary action, and denied mic fallback without a mic opt-in checkbox (ST-TC-31, ST-TC-34)", () => {
    const html = renderBar({
      phase: "listening",
      initiator: "CHILD",
      voiceOn: true,
      recorderState: "denied",
      hasVocabulary: true,
    });

    expect(html).toContain("Kể lại đoạn này");
    expect(html).toContain("Chuyện gì vừa xảy ra?");
    expect(html).toContain("Giải thích đoạn này");
    expect(html).toContain("Nghĩa từ");
    expect(html).toContain("Tiếp tục nghe");
    expect(html).not.toContain("Tự bật micro khi người kể hỏi");
    expect(html).toContain("Chưa mở được micro");
  });

  it("renders active recording indicator when listening with open mic (ST-TC-27)", () => {
    const html = renderBar({
      phase: "listening",
      initiator: "CHILD",
      voiceOn: true,
      recorderState: "recording",
      recorderSeconds: 3,
    });

    expect(html).toContain("Đang nghe em (3s)");
    expect(html).toContain("Gửi lời nói");
  });

  it("maps storytelling API actions cleanly without losing audio clips or playback rate", () => {
    const onRate = vi.fn();

    expect(toStorytellingTurnResponse(null, onRate)).toEqual({
      action: "resume",
      text: "Mình quay lại nghe tiếp câu chuyện nhé.",
    });

    expect(toStorytellingTurnResponse({
      turnId: "t1", resolvedIntent: "REPEAT", action: "REPLAY_SEGMENT",
      responseText: "Nghe lại nhé.", responseAudioUrl: null, playbackRate: null,
      isFallback: false, duplicate: false, resume: { sceneId: 1, segmentId: 2, playbackTimeMs: 0 },
    }, onRate)).toEqual({ action: "replay", text: "Nghe lại nhé." });

    expect(toStorytellingTurnResponse({
      turnId: "t2", resolvedIntent: "SLOW_DOWN", action: "SET_PLAYBACK_RATE",
      responseText: "Chậm lại nhé.", responseAudioUrl: null, playbackRate: 0.85,
      isFallback: false, duplicate: false, resume: { sceneId: 1, segmentId: 2, playbackTimeMs: 4200 },
    }, onRate)).toEqual({ action: "resume", text: "Chậm lại nhé." });
    expect(onRate).toHaveBeenCalledWith(0.85);

    expect(toStorytellingTurnResponse({
      turnId: "t3", resolvedIntent: "WORD_MEANING", action: "PLAY_APPROVED_RESPONSE",
      responseText: "đom đóm: Loài côn trùng phát sáng.", responseAudioUrl: "https://media.test/dom-dom.wav",
      playbackRate: null, isFallback: false, duplicate: false, resume: { sceneId: 1, segmentId: 2, playbackTimeMs: 5000 },
    }, onRate)).toEqual({
      action: "resume",
      text: "đom đóm: Loài côn trùng phát sáng.",
      clip: { url: "https://media.test/dom-dom.wav", text: "đom đóm: Loài côn trùng phát sáng." },
    });

    expect(toStorytellingTurnResponse({
      turnId: "t4", resolvedIntent: "PAUSE", action: "PAUSE",
      responseText: "Tạm dừng.", responseAudioUrl: null, playbackRate: null,
      isFallback: false, duplicate: false, resume: { sceneId: 1, segmentId: 2, playbackTimeMs: 5000 },
    }, onRate)).toEqual({ action: "pause", text: "Tạm dừng." });
  });

  it("exposes childReadingService storytelling client methods", () => {
    expect(typeof childReadingService.storytellingInteract).toBe("function");
    expect(typeof childReadingService.storytellingInteractVoice).toBe("function");
  });
});
