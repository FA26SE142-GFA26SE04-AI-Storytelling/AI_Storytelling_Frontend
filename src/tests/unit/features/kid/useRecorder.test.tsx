import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRecorder } from "@/app/features/kid/useRecorder";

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

let recorder: ReturnType<typeof useRecorder>;
let root: Root;
const getUserMedia = vi.fn();

function Harness() {
  const current = useRecorder(1_000_000);
  useEffect(() => { recorder = current; });
  return null;
}

beforeEach(() => {
  getUserMedia.mockReset().mockRejectedValue(new Error("denied"));
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("document", testDocument);
  vi.stubGlobal("window", { document: testDocument, HTMLIFrameElement: class {} });
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  vi.stubGlobal("MediaRecorder", class { static isTypeSupported() { return true; } });
  root = createRoot(new TestNode(1, "DIV") as unknown as HTMLElement);
});

afterEach(async () => {
  try {
    await act(() => root.unmount());
  } finally {
    vi.unstubAllGlobals();
  }
});

describe("useRecorder microphone request", () => {
  it("asks the browser for echo cancellation, noise suppression and auto gain", async () => {
    await act(() => root.render(<Harness />));

    await act(async () => { await recorder.start(); });

    expect(getUserMedia).toHaveBeenCalledWith({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    expect(recorder.state).toBe("denied");
  });
});
