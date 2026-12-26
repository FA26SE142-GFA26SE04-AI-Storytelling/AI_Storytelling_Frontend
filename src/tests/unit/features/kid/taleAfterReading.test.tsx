import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReadingContent, ReadingScene } from "@/app/types/childReading";

const mic = vi.hoisted(() => ({
  current: { state: "idle", seconds: 0, blob: null as Blob | null, url: null, start: vi.fn(async () => {}), stop: vi.fn(() => true), reset: vi.fn() },
  play: vi.fn(async () => true), halt: vi.fn(),
}));
const player = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("@/app/features/kid/useRecorder", () => ({ useRecorder: () => mic.current }));
vi.mock("@/app/features/kid/interaction/useClips", () => ({
  useClips: () => ({ player: (player.value ??= { play: mic.play, stop: mic.halt }), reading: null, word: null }),
}));

import { afterPages, afterTitle, taleListens } from "@/app/features/kid/KidAfterReading";
import KidTaleRetell from "@/app/features/kid/KidTaleRetell";
import { pageAt } from "@/app/features/kid/scenePictures";
import { taleAudioUrl, taleErrorText, useTaleTalk } from "@/app/features/kid/useTaleTalk";
import { childReadingService } from "@/app/services/childReadingService";

class TestNode extends EventTarget {
  children: TestNode[] = [];
  constructor(public nodeType: number, public nodeName: string) { super(); }
  get tagName() { return this.nodeName; }
  get ownerDocument() { return testDocument; }
  get namespaceURI() { return "http://www.w3.org/1999/xhtml"; }
  appendChild(child: TestNode) { this.children.push(child); }
  removeChild(child: TestNode) { this.children.splice(this.children.indexOf(child), 1); }
}
const testDocument = Object.assign(new EventTarget(), {
  createElement: (tag: string) => new TestNode(1, tag.toUpperCase()),
  createTextNode: () => new TestNode(3, "#text"),
});

type Line = { text: string; audioUrl: string | null };
type Reply = { success: boolean; status?: number; message: string; data: Line | null; errors?: string[] };
let talk: ReturnType<typeof useTaleTalk<Line>>;
let root: Root;
const send = vi.fn<(audio: Blob, signal: AbortSignal) => Promise<Reply>>();
const say = vi.fn();
const hush = vi.fn();
const speechOf = (d: Line) => d;
let followUp: ((d: Line) => (() => void) | null) | undefined;
const onClosed = vi.fn();

function Harness({ active }: { active: boolean }) {
  const current = useTaleTalk<Line>({ active, maxBytes: 1000, maxSeconds: 5, send, speechOf, say, hush, followUp, onClosed });
  useEffect(() => { talk = current; });
  return null;
}
const render = (active = true) => act(async () => { root.render(<Harness active={active} />); });
const recorded = (state: string, blob: Blob | null) => { mic.current = { ...mic.current, state, blob }; };

beforeEach(() => {
  vi.clearAllMocks();
  followUp = undefined;
  recorded("idle", null);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("document", testDocument);
  vi.stubGlobal("window", { document: testDocument, HTMLIFrameElement: class {}, setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout });
  root = createRoot(new TestNode(1, "DIV") as unknown as HTMLElement);
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  vi.unstubAllGlobals();
});

describe("useTaleTalk", () => {
  it("gửi bản ghi đúng một lần rồi phát lời Tale", async () => {
    send.mockResolvedValue({ success: true, message: "", data: { text: "Em kể hay quá!", audioUrl: "data:audio/wav;base64,AA" } });
    recorded("ready", new Blob(["a"]));
    await render();
    await render();
    expect(send).toHaveBeenCalledTimes(1);
    expect(mic.play).toHaveBeenCalledWith([{ url: "data:audio/wav;base64,AA" }]);
    expect(talk.speech?.text).toBe("Em kể hay quá!");
    expect(talk.busy).toBe(false);
  });

  it("lời chưa có tiếng thì đọc bằng giọng trình duyệt", async () => {
    send.mockResolvedValue({ success: true, message: "", data: { text: "Em kể hay quá!", audioUrl: null } });
    recorded("ready", new Blob(["a"]));
    await render();
    expect(say).toHaveBeenCalledWith("Em kể hay quá!");
    expect(mic.play).not.toHaveBeenCalled();
  });

  it("bé sang trang khác khi đang chờ thì không phát tiếng, quay lại vẫn thấy lời Tale", async () => {
    let answer!: (r: Reply) => void;
    send.mockReturnValue(new Promise<Reply>(resolve => { answer = resolve; }));
    recorded("ready", new Blob(["a"]));
    await render();
    expect(talk.busy).toBe(true);
    await render(false);
    await act(async () => { answer({ success: true, message: "", data: { text: "Em kể hay quá!", audioUrl: "x.wav" } }); });
    expect(mic.play).not.toHaveBeenCalled();
    expect(say).not.toHaveBeenCalled();
    expect(talk.speech?.text).toBe("Em kể hay quá!");
  });

  it("xin nghe lại đoạn: Tale nói xong mới kể", async () => {
    const replay = vi.fn();
    followUp = () => replay;
    let spoken!: (played: boolean) => void;
    mic.play.mockReturnValueOnce(new Promise<boolean>(resolve => { spoken = resolve; }));
    send.mockResolvedValue({ success: true, message: "", data: { text: "Mình cùng nghe lại đoạn 2 nhé.", audioUrl: "x.wav" } });
    recorded("ready", new Blob(["a"]));
    await render();
    expect(replay).not.toHaveBeenCalled();
    await act(async () => { spoken(true); });
    expect(replay).toHaveBeenCalledTimes(1);
  });

  it("lời Tale chưa có tiếng thì chỉ hiện chữ rồi kể luôn, không đọc chồng lên giọng kể", async () => {
    const replay = vi.fn();
    followUp = () => replay;
    send.mockResolvedValue({ success: true, message: "", data: { text: "Mình cùng nghe lại đoạn 2 nhé.", audioUrl: null } });
    recorded("ready", new Blob(["a"]));
    await render();
    expect(replay).toHaveBeenCalledTimes(1);
    expect(say).not.toHaveBeenCalled();
  });

  it("bé bấm hỏi tiếp hoặc sang trang khác khi Tale đang nói thì không kể lại nữa", async () => {
    for (const interrupt of [async () => { await act(async () => { await talk.start(); }); }, () => render(false)]) {
      const replay = vi.fn();
      followUp = () => replay;
      let spoken!: (played: boolean) => void;
      mic.play.mockReturnValueOnce(new Promise<boolean>(resolve => { spoken = resolve; }));
      send.mockResolvedValue({ success: true, message: "", data: { text: "Mình cùng nghe lại đoạn 2 nhé.", audioUrl: "x.wav" } });
      recorded("ready", new Blob(["a"]));
      await render();
      await interrupt();
      await act(async () => { spoken(false); });
      expect(replay).not.toHaveBeenCalled();
    }
  });

  it("rời trang khi đang ghi thì tắt micro", async () => {
    recorded("recording", null);
    await render();
    await render(false);
    expect(mic.current.reset).toHaveBeenCalled();
    expect(mic.halt).toHaveBeenCalled();
  });

  it("đóng màn thì huỷ lượt đang gửi", async () => {
    let signal!: AbortSignal;
    send.mockImplementation((_, s) => { signal = s; return new Promise(() => {}); });
    recorded("ready", new Blob(["a"]));
    await render();
    await act(async () => { root.render(null); });
    expect(signal.aborted).toBe(true);
  });

  it("lỗi mạng thì mời thử lại; bị chặn thì nói lý do; không đọc mã lỗi cho bé", () => {
    expect(taleErrorText(undefined, "Failed to fetch")).toBe("Mình chưa nghe được. Em thử lại nhé.");
    expect(taleErrorText(409, "STALE_STORYTELLING_PACKAGE")).toBe("Mình chưa nghe được. Em thử lại nhé.");
    expect(taleErrorText(403, "Bố mẹ chưa bật chức năng này.")).toBe("Bố mẹ chưa bật chức năng này.");
  });

  it("Admin vừa tắt Tale: báo nơi gọi đổi màn, không đọc lỗi cho bé", async () => {
    send.mockResolvedValue({ success: false, status: 403, message: "Trợ lý chưa sẵn sàng.", data: null, errors: ["STORYTELLING_UNAVAILABLE"] });
    recorded("ready", new Blob(["a"]));
    await render();
    expect(onClosed).toHaveBeenCalledTimes(1);
    expect(say).not.toHaveBeenCalled();
    expect(talk.speech).toBeNull();
    expect(talk.busy).toBe(false);
  });

  it("câu định sẵn dùng bản thu ở máy; khoá lạ không thành đường dẫn", () => {
    expect(taleAudioUrl({ text: "", audioUrl: null, replyKey: "safe-tell" })).toBe("/audio/tale/safe-tell.wav");
    expect(taleAudioUrl({ text: "", audioUrl: null, replyKey: "../x" })).toBeNull();
  });
});

describe("pageAt", () => {
  const scene = (sceneIndex: number, pictures: number) => ({ sceneId: sceneIndex + 1, sceneIndex, text: "abcdef", illustrationUrl: "a", segments: [],
    illustrations: Array.from({ length: pictures }, (_, i) => ({ url: `p${i}`, beatOrder: i, startOffset: i, endOffset: i + 1 })) }) as unknown as ReadingScene;

  it("đếm trang theo từng tranh, đúng số bé thấy trên màn", () => {
    const scenes = [scene(0, 2), scene(1, 1)];
    expect(pageAt(scenes, 2)).toMatchObject({ scene: { sceneIndex: 0 }, picture: 1 });
    expect(pageAt(scenes, 3)).toMatchObject({ scene: { sceneIndex: 1 }, picture: 0 });
    expect(pageAt(scenes, 4)).toBeNull();
    expect(pageAt(scenes, 0)).toBeNull();
  });
});

describe("Trang sau khi đọc", () => {
  const content = { storytellingConversationEnabled: true } as ReadingContent;

  it("kể lại và hỏi Tale đứng trước, tối đa 5 trang", () => {
    expect(afterPages({ voice: true, reflection: true, quiz: true })).toEqual(["retell", "ask", "feeling", "favorite", "quiz"]);
    expect(afterPages({ voice: false, reflection: false, quiz: false })).toEqual(["ask"]);
  });

  it("chỉ gọi Tale khi được phép; nếu không thì quay về gửi bố mẹ", () => {
    expect(taleListens(content, true)).toBe(true);
    expect(taleListens(content, false)).toBe(false);
    expect(taleListens({ ...content, storytellingConversationEnabled: false }, true)).toBe(false);
    expect(taleListens({ ...content, storytellingBedtimeMode: true }, true)).toBe(false);
    expect(taleListens({ ...content, storytellingVoiceInputMode: "Off" }, true)).toBe(false);
    expect(taleListens({ ...content, storytellingVoiceInputMode: "WindowOnly" }, true)).toBe(false);
    expect(taleListens(null, true)).toBe(false);
    expect(afterTitle("retell", false)).toBe("Bé kể lại cho bố mẹ nghe nhé");
    expect(afterTitle("retell", true)).toBe("Bé kể lại cho Tale nghe nhé");
  });

  it("chưa kể thì không có sao và chưa mời gửi bố mẹ", () => {
    const html = renderToStaticMarkup(<KidTaleRetell token="t" sessionId={31} active say={say} hush={hush} />);
    expect(html).toContain("Bấm để kể");
    expect(html).not.toContain("trên 3 sao");
    expect(html).not.toContain("Gửi bố mẹ");
  });

  it("gửi kèm các cảnh đã kể ở lần trước", async () => {
    const fetchMock = vi.fn(async (...args: [string, RequestInit]) => { void args; return new Response(JSON.stringify({ success: true, data: null })); });
    vi.stubGlobal("fetch", fetchMock);
    await childReadingService.storytellingRetell("token", 31, new Blob(["a"], { type: "audio/wav" }), [4, 5]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("/child/reading/sessions/31/storytelling/retell");
    expect((init.body as FormData).getAll("ToldSceneIds")).toEqual(["4", "5"]);
    expect((init.body as FormData).get("Audio")).toBeInstanceOf(Blob);
  });
});
