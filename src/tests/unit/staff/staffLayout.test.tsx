import { act, useEffect, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type StaffApp from "@/app/features/staff/StaffApp";
import StaffLayout from "@/app/staff/layout";

const navigation = vi.hoisted(() => ({
  params: {} as { section?: string },
  search: new URLSearchParams(),
  router: { push: vi.fn(), replace: vi.fn() },
}));
let user: { role: "Administrator" } | null;
let mounts: number;
let navigate: ComponentProps<typeof StaffApp>["onNavigate"];

vi.mock("next/navigation", () => ({
  useParams: () => navigation.params,
  useRouter: () => navigation.router,
  useSearchParams: () => navigation.search,
}));
vi.mock("@/app/context/AuthContext", () => ({
  useAuth: () => ({ user, isLoading: false }),
}));
vi.mock("@/app/lib/motion", () => ({ useClickRipple: vi.fn() }));
vi.mock("@/app/features/staff/StaffApp", () => ({
  default: function StaffAppStub({ initialSection, onNavigate }: ComponentProps<typeof StaffApp>) {
    useEffect(() => { mounts += 1; }, []);
    navigate = onNavigate;
    return initialSection;
  },
}));

// Vitest runs in Node. These nodes provide the DOM operations used by this fixture.
class TestNode extends EventTarget {
  readonly children: TestNode[] = [];
  textContent = "";

  constructor(readonly nodeType: number, readonly nodeName: string) {
    super();
  }

  get tagName() { return this.nodeName; }
  get ownerDocument() { return testDocument; }
  get namespaceURI() { return "http://www.w3.org/1999/xhtml"; }

  appendChild(child: TestNode) { this.children.push(child); }
  removeChild(child: TestNode) { this.children.splice(this.children.indexOf(child), 1); }
  setAttribute() {}
}

const testDocument = Object.assign(new EventTarget(), {
  createElement: (tag: string) => new TestNode(1, tag.toUpperCase()),
  createTextNode: (text: string) => Object.assign(new TestNode(3, "#text"), { nodeValue: text }),
});

let container: TestNode;
let root: Root;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("document", testDocument);
  vi.stubGlobal("window", { document: testDocument, HTMLIFrameElement: class {} });
  navigation.params = { section: "permissions" };
  navigation.search = new URLSearchParams();
  user = { role: "Administrator" };
  mounts = 0;
  navigate = undefined;
  container = new TestNode(1, "DIV");
  root = createRoot(container as unknown as HTMLElement);
});

afterEach(async () => {
  try {
    await act(() => root.unmount());
  } finally {
    vi.unstubAllGlobals();
  }
});

async function renderLayout() {
  await act(() => root.render(<StaffLayout>Staff index</StaffLayout>));
}

describe("StaffLayout", () => {
  it("updates the section while keeping the same StaffApp mounted", async () => {
    await renderLayout();
    expect(container.children[0]).toHaveProperty("nodeValue", "permissions");

    navigation.params = { section: "audit" };
    await renderLayout();

    expect(container.children[0]).toHaveProperty("nodeValue", "audit");
    expect(mounts).toBe(1);
  });

  it("renders the index children when there is no section", async () => {
    navigation.params = {};
    await renderLayout();

    expect(container.children[0]).toHaveProperty("nodeValue", "Staff index");
    expect(mounts).toBe(0);
    expect(navigation.router.replace).not.toHaveBeenCalled();
  });

  it("navigates with the story ID and preserves scroll", async () => {
    await renderLayout();

    expect(navigate).toBeTypeOf("function");
    navigate?.("audit", 5);

    expect(navigation.router.push).toHaveBeenCalledWith("/staff/audit?storyId=5", { scroll: false });
  });

  it("redirects a signed-out visitor to login", async () => {
    user = null;
    await renderLayout();

    expect(navigation.router.replace).toHaveBeenCalledWith("/login");
    expect(mounts).toBe(0);
  });
});
