import { describe, expect, it } from "vitest";
import { encodeMonoWav, joinMonoWavs, WAV_SAMPLE_RATE } from "@/app/lib/wav";

describe("joinMonoWavs", () => {
  it("plays the recordings one after another as one valid file", async () => {
    const joined = joinMonoWavs([encodeMonoWav(new Float32Array([0.5, -0.5])), encodeMonoWav(new Float32Array([1]))]);
    const expected = encodeMonoWav(new Float32Array([0.5, -0.5, 1]));

    expect(joined.type).toBe("audio/wav");
    expect(new Uint8Array(await joined.arrayBuffer())).toEqual(new Uint8Array(await expected.arrayBuffer()));
    expect(new DataView(await joined.arrayBuffer()).getUint32(24, true)).toBe(WAV_SAMPLE_RATE);
  });
});
