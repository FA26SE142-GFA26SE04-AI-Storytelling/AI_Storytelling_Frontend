import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Mỗi màn là một chunk riêng: khung trang mà import tĩnh một màn (hoặc một hằng trong file của màn) thì mọi người lại phải tải màn đó.
const SHELLS = [
  { file: "app/components/shell/ParentShell.tsx", allowed: ["@/app/features/staff/staffAccess"], lazy: ["KidMode"] },
  {
    file: "app/features/staff/StaffApp.tsx",
    allowed: ["@/app/features/story-workflow/storyStudioSession", "./AdminSidebar", "./adminTodo", "./staffPageAccess", "./staffAccess", "./leaveGuard", "./ui", "./staffStyles", "./roadmapReviewNotification"],
    lazy: [],
  },
];

describe.each(SHELLS)("$file", ({ file, allowed, lazy }) => {
  const source = readFileSync(path.resolve(process.cwd(), file), "utf8").replaceAll("\r\n", "\n");

  it("không import tĩnh màn nào", () => {
    const targets = [...source.matchAll(/^import (?!type )(?:[^;]*? from )?["']([^"']+)["']/gm)].map((m) => m[1]);
    const screens = targets.filter((t) => (t.startsWith("@/app/features/") || (file.includes("staff") && t.startsWith("./"))) && !allowed.includes(t));
    expect(screens).toEqual([]);
  });

  it("mọi màn trong bảng trang được tải động, kèm màn chờ", () => {
    const declared = new Set([...source.matchAll(/^const (\w+) = dynamic(?:<\w+>)?\(/gm)].map((m) => m[1]));
    const tables = [...source.matchAll(/^const (?:VIEWS|PAGES|ACCOUNT_PAGES|CREATOR_ACCOUNT_PAGES)\b[\s\S]*?^[}\]];/gm)].map((m) => m[0]).join("\n");
    const used = [
      ...[...tables.matchAll(/view: ([A-Z]\w+)/g)].map((m) => m[1]),
      ...[...tables.matchAll(/^ {2}"?[\w-]+"?: ([A-Z]\w+),/gm)].map((m) => m[1]),
      ...[...tables.matchAll(/=> <([A-Z]\w+)/g)].map((m) => m[1]),
      ...lazy,
    ];
    expect(used.length).toBeGreaterThan(8);
    expect([...new Set(used)].filter((name) => !declared.has(name))).toEqual([]);
    expect(source.match(/loading:/g)?.length).toBe(declared.size);
  });
});
