import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import KidTale from "@/app/features/kid/KidTale";
import { clampTalePosition, taleBubbleMaxWidth, taleBubbleSide, taleVerticalAlign } from "@/app/features/kid/useTalePosition";
import KidStorytellingBar, { failedTurnResponse, toStorytellingTurnResponse, type KidStorytellingBarProps } from "@/app/features/kid/KidStorytellingBar";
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

    // Bé xin đúng đoạn: dừng đoạn đang kể để màn đọc mở các trang đó.
    expect(toStorytellingTurnResponse({
      turnId: "t1b", resolvedIntent: "REPEAT", action: "REPLAY_SEGMENT",
      responseText: "Mình cùng nghe lại đoạn 1 và đoạn 2 nhé.", responseAudioUrl: null, playbackRate: null, replayPages: [1, 2],
      isFallback: false, duplicate: false, resume: { sceneId: 1, segmentId: 2, playbackTimeMs: 0 },
    }, onRate)).toEqual({ action: "pause", text: "Mình cùng nghe lại đoạn 1 và đoạn 2 nhé.", replayPages: [1, 2] });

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

  it("speaks the answer when a command came with a question, and shows what was heard", () => {
    const base = { turnId: "t6", resolvedIntent: "EXPLAIN", responseText: "Vì Thỏ mất cà rốt.", responseAudioUrl: "data:audio/wav;base64,AA",
      playbackRate: null, isFallback: false, duplicate: false, resume: { sceneId: 1, segmentId: 2, playbackTimeMs: 0 }, heardText: "vì sao thỏ khóc" };
    const clip = { url: "data:audio/wav;base64,AA", text: "Vì Thỏ mất cà rốt." };
    const onRate = vi.fn();
    expect(toStorytellingTurnResponse({ ...base, action: "REPLAY_SEGMENT", replayPages: [1] }))
      .toEqual({ action: "pause", text: clip.text, clip, replayPages: [1], heardText: "vì sao thỏ khóc" });
    expect(toStorytellingTurnResponse({ ...base, action: "REPLAY_SEGMENT" })).toMatchObject({ action: "replay", clip });
    expect(toStorytellingTurnResponse({ ...base, action: "SET_PLAYBACK_RATE", playbackRate: 0.85 }, onRate)).toMatchObject({ action: "resume", clip });
    expect(onRate).toHaveBeenCalledWith(0.85);
    expect(toStorytellingTurnResponse({ ...base, action: "PAUSE" })).toMatchObject({ action: "pause", clip });
    for (const phase of ["responding", "narrating"] as const)
      expect(renderBar({ phase, responseText: clip.text, heardText: base.heardText })).toContain("Tale nghe em hỏi: “vì sao thỏ khóc”");
  });

  it("plays the recorded reply for what the child says about themselves", () => {
    const base = { turnId: "t5", resolvedIntent: "FIXED_REPLY", responseAudioUrl: null, playbackRate: null, isFallback: false,
      duplicate: false, resume: { sceneId: 1, segmentId: 2, playbackTimeMs: 0 } };
    // Bé cần người lớn: nói lời đáp rồi dừng truyện.
    expect(toStorytellingTurnResponse({ ...base, action: "PAUSE", responseText: "Em nhờ ba mẹ giúp nhé, mình đợi em.", replyKey: "need-help" }))
      .toEqual({ action: "pause", text: "Em nhờ ba mẹ giúp nhé, mình đợi em.", clip: { url: "/audio/tale/need-help.wav", text: "Em nhờ ba mẹ giúp nhé, mình đợi em." } });
    expect(toStorytellingTurnResponse({ ...base, action: "PLAY_APPROVED_RESPONSE", responseText: "Chào em!", replyKey: "hello" }))
      .toEqual({ action: "resume", text: "Chào em!", clip: { url: "/audio/tale/hello.wav", text: "Chào em!" } });
    // Gọi tên lần nữa khi người kể đang chờ: dùng bản thu "nghe đây" sẵn có rồi nghe tiếp.
    expect(toStorytellingTurnResponse({ ...base, action: "PLAY_APPROVED_RESPONSE", responseText: "Tale nghe đây, em hỏi đi!", replyKey: "listening", listenAgain: true }))
      .toEqual({ action: "resume", text: "Tale nghe đây, em hỏi đi!", clip: { url: "/audio/tale-listening.wav", text: "Tale nghe đây, em hỏi đi!" }, listenAgain: true });
    // Mã lạ không được ghép thành đường dẫn.
    expect(toStorytellingTurnResponse({ ...base, action: "PLAY_APPROVED_RESPONSE", responseText: "Chào em!", replyKey: "../x" }))
      .toEqual({ action: "resume", text: "Chào em!", clip: undefined });
  });

  it("has a recording for every fixed reply", () => {
    const keys = ["safe-tell", "safe-urgent", "need-help", "need-pain", "feel-sad", "feel-bored", "feel-tired", "feel-angry", "feel-happy",
      "tale-who", "tale-age", "tale-help", "tale-fine", "hello", "thanks", "love", "bye", "off-topic", "other-story", "volume", "private",
      "word-unknown", "not-told", "section-unfinished", "not-heard-again"];
    expect(readdirSync("public/audio/tale").sort()).toEqual(keys.map((key) => `${key}.wav`).sort());
  });

  it("ends every recording in silence instead of playing file metadata as noise", () => {
    const files = ["public/audio", "public/audio/tale"].flatMap((folder) =>
      readdirSync(folder).filter((name) => name.endsWith(".wav")).map((name) => `${folder}/${name}`));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const wav = readFileSync(file);
      expect(wav.toString("latin1", 0, 4), file).toBe("RIFF");
      expect(wav.readUInt32LE(4), file).toBe(wav.length - 8);
      expect(wav.toString("latin1", 36, 40), file).toBe("data");
      const end = 44 + wav.readUInt32LE(40);
      expect(end, file).toBeLessThanOrEqual(wav.length);
      if (end < wav.length) {
        expect(wav.toString("latin1", end, end + 4), file).toBe("C2PA");
        expect(end + 8 + wav.readUInt32LE(end + 4), file).toBe(wav.length);
      }
      // Một file WAV nằm trong phần âm thanh nghĩa là bị bọc hai lần.
      expect(wav.toString("latin1", 44, 48), file).not.toBe("RIFF");
      const tail = Array.from({ length: 1200 }, (_, i) => Math.abs(wav.readInt16LE(end - 2 * (i + 1))));
      expect(Math.max(...tail), file).toBeLessThan(1000);
    }
  });

  it("tells the child when a question could not reach the server, and stays quiet when it was refused", () => {
    for (const status of [undefined, 0, 500, 503]) {
      expect(failedTurnResponse(status)).toMatchObject({ action: "resume", text: "Tale chưa nối được mạng, mình nghe truyện tiếp nhé!", clip: { url: "/audio/tale-offline.wav" } });
    }
    expect(failedTurnResponse(403)).toEqual(toStorytellingTurnResponse(null));
    expect(readdirSync("public/audio").filter((name) => name.endsWith(".wav")).sort())
      .toEqual(["tale-heard.wav", "tale-listening.wav", "tale-maybe.wav", "tale-offline.wav"]);
  });

  it("shows Tale as one button that names its microphone and says what it is doing", () => {
    const render = (on: boolean, canToggle: boolean) => renderToStaticMarkup(
      <KidTale status={{ state: "ready", text: "Em gọi “Tale ơi” rồi hỏi nhé" }} on={on} canToggle={canToggle} onToggle={() => {}} />);
    expect(render(true, true)).toContain('data-state="ready"');
    expect(render(true, true)).toMatch(/<button[^>]*aria-label="Micro của Tale"[^>]*aria-pressed="true"/);
    expect(render(true, true)).toContain("Em gọi “Tale ơi” rồi hỏi nhé");
    expect(render(false, false)).toMatch(/aria-pressed="false"[^>]*disabled/);
  });

  it("renders 3D stage, fallback frog, active flags, voice wave, and sleep Zzz per state", () => {
    const renderState = (state: "ready" | "hearing" | "thinking" | "talking" | "starting" | "resting" | "off" | "trouble") =>
      renderToStaticMarkup(
        <KidTale status={{ state, text: `Trạng thái ${state}` }} on={state !== "off"} canToggle onToggle={() => {}} />,
      );

    for (const s of ["ready", "starting", "resting", "off", "trouble"] as const) {
      const html = renderState(s);
      expect(html).toContain('data-active="false"');
      expect(html).toContain('class="kid-tale-3d"');
      expect(html).toContain('class="kid-tale-fallback"');
      expect(html).toContain('role="status"');
      expect(html).toContain(`aria-label="Micro của Tale"`);
    }

    for (const s of ["hearing", "thinking", "talking"] as const) {
      const html = renderState(s);
      expect(html).toContain('data-active="true"');
      expect(html).toContain('class="kid-tale-3d"');
      expect(html).toContain('class="kid-tale-fallback"');
      expect(html).not.toContain('class="kid-tale-zzz"');
    }

    expect(renderState("hearing")).toContain('class="kid-tale-wave"');
    expect(renderState("talking")).toContain('class="kid-tale-wave"');
    expect(renderState("thinking")).not.toContain('class="kid-tale-wave"');
    expect(renderState("off")).toContain('class="kid-tale-zzz"');
    expect(renderState("resting")).toContain('class="kid-tale-zzz"');
  });

  it("supports clamping, side flipping, and renders drag/move controls on KidTale", () => {
    const vp = { width: 1200, height: 800 };
    expect(clampTalePosition({ x: -40, y: -20 }, 112, vp)).toEqual({ x: 12, y: 12 });
    expect(clampTalePosition({ x: 1500, y: 950 }, 112, vp)).toEqual({ x: 1076, y: 676 });
    expect(clampTalePosition({ x: 300.4, y: 240.6 }, 112, vp)).toEqual({ x: 300, y: 241 });

    expect(taleBubbleSide(120, 112, 1200)).toBe("right");
    expect(taleBubbleSide(900, 112, 1200)).toBe("left");
    expect(taleVerticalAlign(80, 112, 800)).toBe("top");
    expect(taleVerticalAlign(340, 112, 800)).toBe("center");
    expect(taleVerticalAlign(620, 112, 800)).toBe("bottom");
    expect(taleBubbleMaxWidth(80, 112, 1000, "right")).toBe(360);
    expect(taleBubbleMaxWidth(820, 112, 1000, "left")).toBe(360);
    expect(taleBubbleMaxWidth(220, 112, 500, "left")).toBe(204);

    const html = renderToStaticMarkup(
      <KidTale status={{ state: "ready", text: "Em gọi “Tale ơi” rồi hỏi nhé" }} on canToggle onToggle={() => {}}>
        <KidStorytellingBar {...baseProps} responseText="Mình chưa nghe rõ lời em nói." />
      </KidTale>,
    );
    expect(html).toContain('data-floating="false"');
    expect(html).toContain('data-side="right"');
    expect(html).toContain('data-valign="center"');
    expect(html).toContain('class="kid-tale-drag"');
    expect(html).toContain('class="kid-tale-dialog"');
    expect(html).toContain('aria-label="Di chuyển Tale"');
    expect(html).toContain("Mình chưa nghe rõ lời em nói.");
    const dialogIdx = html.indexOf('class="kid-tale-dialog"');
    expect(html.indexOf("Mình chưa nghe rõ lời em nói.")).toBeGreaterThan(dialogIdx);
  });

  it("exposes childReadingService storytelling client methods", () => {
    expect(typeof childReadingService.storytellingInteract).toBe("function");
    expect(typeof childReadingService.storytellingInteractVoice).toBe("function");
  });
});
