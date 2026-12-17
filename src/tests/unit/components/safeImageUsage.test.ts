import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const appDir = path.resolve(process.cwd(), "app");
const walk = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
  entry.isDirectory() ? walk(path.join(dir, entry.name)) : /\.tsx?$/.test(entry.name) ? [path.join(dir, entry.name)] : []);
const read = (file: string) => fs.readFileSync(path.join(appDir, file), "utf8");

// Ảnh trong ứng dụng đi qua SafeImage: ảnh lỗi hoặc thiếu đường dẫn hiện hình mặc định thay vì ô ảnh vỡ.
describe("ảnh dùng SafeImage", () => {
  it("không màn nào dùng next/image, vì nó không có hình mặc định khi ảnh lỗi", () => {
    const users = walk(appDir).filter((file) => /from ["']next\/image["']/.test(fs.readFileSync(file, "utf8")));
    expect(users.map((file) => path.relative(appDir, file).replaceAll("\\", "/"))).toEqual([]);
  });

  it.each(["features/learning/OverviewTab.tsx", "features/staff/BadgeManagement.tsx"])(
    "%s hiện ảnh huy hiệu bằng SafeImage", (file) => {
      expect(read(file)).toMatch(/import SafeImage from ["']@\/app\/components\/SafeImage["']/);
    });
});
