import { describe, expect, it } from "vitest";
import { createSpeechDetector, createUtteranceCapture, resampleMono } from "@/app/features/kid/useBargeIn";

/** Đưa mức âm thanh mỗi 50 ms; trả về thời điểm (ms) đầu tiên phát hiện bé nói, hoặc null. */
function run(levels: number[], detector = createSpeechDetector()) {
  for (let i = 0; i < levels.length; i++) if (detector.push(levels[i], i * 50)) return i * 50;
  return null;
}
const repeat = (level: number, ms: number) => Array.from({ length: ms / 50 }, () => level);

describe("createSpeechDetector (hands-free, ST-TC-35)", () => {
  it("ignores steady narrator echo and room noise", () => {
    expect(run([...repeat(0.004, 1000), ...repeat(0.006, 4000)])).toBeNull();
  });

  it("ignores short bursts such as a cough or a page turn", () => {
    expect(run([...repeat(0.004, 1000), ...repeat(0.08, 150), ...repeat(0.004, 1000)])).toBeNull();
  });

  it("detects sustained speech well above the noise floor", () => {
    const at = run([...repeat(0.004, 1000), ...repeat(0.08, 600)]);
    expect(at).not.toBeNull();
    expect(at!).toBeLessThanOrEqual(1000 + 400);
  });

  it("hears a short, quiet \"Tale ơi\" over the storyteller's echo", () => {
    // Đường bao độ to của một câu "Tale ơi" thật: ngắn, có khoảng nhỏ giữa hai tiếng.
    const call = [0.33, 0.57, 0.39, 0.48, 0.44, 0.33, 0.12, 0.1, 0.31, 0.45, 0.4, 0.29, 0.21, 0.15].map(v => v * 0.07);
    const echo = Array.from({ length: 40 }, (_, i) => [0.003, 0.007, 0.011, 0.005][i % 4]);
    expect(run([...echo, ...call])).not.toBeNull();
    expect(run([...echo, ...echo, ...echo])).toBeNull();
  });

  it("does not trigger during warm-up while the floor is still unknown", () => {
    expect(run(repeat(0.08, 500))).toBeNull();
  });

  it("fires once per detector until reset", () => {
    const detector = createSpeechDetector();
    expect(run([...repeat(0.004, 1000), ...repeat(0.08, 600)], detector)).not.toBeNull();
    expect(detector.push(0.08, 2000)).toBe(false);
  });
});

/** Khối 50 ms ở 1 kHz (50 mẫu) mang một giá trị đánh dấu để biết khối nào lọt vào bản ghi. */
const chunk = (marker: number) => new Float32Array(50).fill(marker);
function feed(capture: ReturnType<typeof createUtteranceCapture>, parts: { level: number; marker: number; ms: number }[], startAt = 0) {
  const events: string[] = []; let now = startAt; let samples: Float32Array | null = null;
  for (const part of parts) for (let t = 0; t < part.ms; t += 50) {
    const result = capture.push(chunk(part.marker), part.level, now);
    if (result.event) events.push(`${result.event}@${now}`);
    if (result.samples) samples = result.samples;
    now += 50;
  }
  return { events, samples };
}

describe("createUtteranceCapture (hands-free giữ đầu câu)", () => {
  it("keeps the speech that triggered detection and stops after a pause", () => {
    const capture = createUtteranceCapture(1000);
    const { events, samples } = feed(capture, [
      { level: 0.004, marker: 0, ms: 1000 },
      { level: 0.08, marker: 0.5, ms: 600 },
      { level: 0.004, marker: 0, ms: 1000 },
    ]);
    expect(events[0]).toMatch(/^speech@/);
    expect(events.at(-1)).toMatch(/^done@/);
    const speech = Array.from(samples!).filter((value) => value === 0.5).length;
    expect(speech).toBe(600); // cả 600 ms tiếng nói, kể cả 300 ms dùng để phát hiện
  });

  it("caps the utterance length and keeps only a short pre-roll before speech", () => {
    const capture = createUtteranceCapture(1000);
    const { samples } = feed(capture, [
      { level: 0.004, marker: 0.1, ms: 3000 },
      { level: 0.08, marker: 0.5, ms: 20_000 },
    ]);
    // Câu hỏi nhiều ý dài tới 15 giây vẫn được ghi trọn.
    expect(samples!.length).toBeGreaterThanOrEqual(15_000);
    expect(samples!.length).toBeLessThanOrEqual(15_000 + 1000);
    expect(Array.from(samples!).filter((value) => value === 0.1).length).toBeLessThanOrEqual(800);
  });

  it("ignores input while not armed so the storyteller's reply cannot trigger a turn", () => {
    const capture = createUtteranceCapture(1000);
    capture.setArmed(false);
    const { events } = feed(capture, [{ level: 0.004, marker: 0, ms: 1000 }, { level: 0.08, marker: 0.5, ms: 600 }]);
    expect(events).toEqual([]);
  });

  it("still hears someone who speaks again right after a short pause", () => {
    const { events } = feed(createUtteranceCapture(1000), [
      { level: 0.004, marker: 0, ms: 1000 },
      { level: 0.08, marker: 0.5, ms: 600 },
      { level: 0.004, marker: 0, ms: 900 },
      { level: 0.08, marker: 0.5, ms: 600 },
      { level: 0.004, marker: 0, ms: 900 },
    ]);
    expect(events.filter(event => event.startsWith("done"))).toHaveLength(2);
  });

  it("learns a constant loud noise instead of recording it again and again", () => {
    const { events } = feed(createUtteranceCapture(1000), [
      { level: 0.004, marker: 0, ms: 1000 },
      { level: 0.08, marker: 0.5, ms: 30_000 },
    ]);
    expect(events.filter(event => event.startsWith("done"))).toHaveLength(1);
  });

  it("hears a question spoken right after the story pauses, using the noise floor it already learned", () => {
    const question = (keepFloor: boolean) => {
      const capture = createUtteranceCapture(1000);
      feed(capture, [{ level: 0.004, marker: 0, ms: 1000 }]);
      capture.setArmed(false);
      capture.setArmed(true, keepFloor);
      return feed(capture, [{ level: 0.08, marker: 0.5, ms: 600 }, { level: 0.004, marker: 0, ms: 1000 }]).samples;
    };
    expect(question(true)).not.toBeNull();
    expect(question(false)).toBeNull(); // kể tiếp: phải học lại tiếng nền vì có tiếng kể vọng lại
  });

  it("does not take the storyteller for the child when the story starts after a quiet wait", () => {
    const startStory = (relearn: boolean) => {
      const capture = createUtteranceCapture(1000);
      feed(capture, [{ level: 0.002, marker: 0, ms: 1000 }]);
      if (relearn) capture.relearn();
      return feed(capture, [{ level: 0.015, marker: 0.5, ms: 3000 }], 1000).events;
    };
    expect(startStory(false)).not.toEqual([]);
    expect(startStory(true)).toEqual([]);
  });

  it("says it can hear the child only after learning the noise, on a page where it listens", () => {
    const capture = createUtteranceCapture(1000);
    expect(capture.ready(0)).toBe(false);
    feed(capture, [{ level: 0.002, marker: 0, ms: 500 }]);
    expect(capture.ready(500)).toBe(false);
    feed(capture, [{ level: 0.002, marker: 0, ms: 500 }], 500);
    expect(capture.ready(1000)).toBe(true);
    capture.setArmed(false);
    expect(capture.ready(1000)).toBe(false);
  });

  it("relearns the noise after the current question when the story starts while the child is speaking", () => {
    const capture = createUtteranceCapture(1000);
    feed(capture, [{ level: 0.002, marker: 0, ms: 1000 }, { level: 0.08, marker: 0.5, ms: 600 }]);
    expect(capture.capturing()).toBe(true);
    capture.relearn();
    expect(capture.capturing()).toBe(true);
    const { events } = feed(capture, [{ level: 0.002, marker: 0, ms: 800 }, { level: 0.015, marker: 0.5, ms: 3000 }], 1600);
    expect(events.map(event => event.split("@")[0])).toEqual(["done"]);
  });
});

describe("resampleMono", () => {
  it("averages down to the target rate", () => {
    const out = resampleMono(new Float32Array([1, 1, 1, 1, 0, 0, 0, 0]), 48_000, 12_000);
    expect(Array.from(out)).toEqual([1, 0]);
  });
});
