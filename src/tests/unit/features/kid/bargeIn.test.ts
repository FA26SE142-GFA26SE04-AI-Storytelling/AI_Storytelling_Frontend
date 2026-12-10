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
function feed(capture: ReturnType<typeof createUtteranceCapture>, parts: { level: number; marker: number; ms: number }[]) {
  const events: string[] = []; let now = 0; let samples: Float32Array | null = null;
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
      { level: 0.08, marker: 0.5, ms: 10_000 },
    ]);
    expect(samples!.length).toBeLessThanOrEqual(7000 + 1000);
    expect(Array.from(samples!).filter((value) => value === 0.1).length).toBeLessThanOrEqual(800);
  });

  it("ignores input while not armed so the storyteller's reply cannot trigger a turn", () => {
    const capture = createUtteranceCapture(1000);
    capture.setArmed(false);
    const { events } = feed(capture, [{ level: 0.004, marker: 0, ms: 1000 }, { level: 0.08, marker: 0.5, ms: 600 }]);
    expect(events).toEqual([]);
  });
});

describe("resampleMono", () => {
  it("averages down to the target rate", () => {
    const out = resampleMono(new Float32Array([1, 1, 1, 1, 0, 0, 0, 0]), 48_000, 12_000);
    expect(Array.from(out)).toEqual([1, 0]);
  });
});
