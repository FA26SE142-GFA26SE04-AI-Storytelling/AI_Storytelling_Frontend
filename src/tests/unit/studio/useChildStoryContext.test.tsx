import { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AIStoryInputContextDto } from '@/app/types/aiStory';

const api = vi.hoisted(() => ({ getCreationContext: vi.fn() }));
vi.mock('@/app/services/aiStoryCreationService', () => ({ aiStoryCreationService: api }));

import { useChildStoryContext } from '@/app/features/studio/useChildStoryContext';

class TestNode extends EventTarget {
  children: TestNode[] = [];
  constructor(public nodeType: number, public nodeName: string) { super(); }
  get tagName() { return this.nodeName; }
  get ownerDocument() { return testDocument; }
  get namespaceURI() { return 'http://www.w3.org/1999/xhtml'; }
  appendChild(child: TestNode) { this.children.push(child); }
  removeChild(child: TestNode) { this.children.splice(this.children.indexOf(child), 1); }
}
const testDocument = Object.assign(new EventTarget(), {
  createElement: (tag: string) => new TestNode(1, tag.toUpperCase()),
  createTextNode: () => new TestNode(3, '#text'),
});

let current: AIStoryInputContextDto | null;
let root: Root;
function Harness({ childId }: { childId: number | null }) {
  const context = useChildStoryContext(childId);
  useEffect(() => { current = context; });
  return null;
}
const show = (childId: number | null) => act(async () => { root.render(<Harness childId={childId} />); });

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', testDocument);
  vi.stubGlobal('HTMLIFrameElement', class {});
  api.getCreationContext.mockReset().mockImplementation(async (id: number) => ({ success: true, message: '', data: { childProfileId: id } }));
  root = createRoot(new TestNode(1, 'DIV') as unknown as Element);
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  vi.unstubAllGlobals();
});

describe('useChildStoryContext', () => {
  it('chưa biết bé nào thì không gọi API', async () => {
    await show(null);
    expect(current).toBeNull();
    expect(api.getCreationContext).not.toHaveBeenCalled();
  });

  it('tải một lần cho mỗi bé', async () => {
    await show(7);
    await show(7);
    expect(current).toMatchObject({ childProfileId: 7 });
    expect(api.getCreationContext).toHaveBeenCalledTimes(1);
  });

  it('đổi bé thì không giữ thông tin của bé trước', async () => {
    await show(7);
    api.getCreationContext.mockReturnValue(new Promise(() => {}));
    await show(8);
    expect(current).toBeNull();
  });

  it('tải lỗi thì trả null', async () => {
    api.getCreationContext.mockResolvedValue({ success: false, message: 'Mất mạng', data: null });
    await show(7);
    expect(current).toBeNull();
  });
});
