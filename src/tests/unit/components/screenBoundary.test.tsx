import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ScreenBoundary from "@/app/components/ScreenBoundary";

const failed = (props = {}) => {
  const boundary = new ScreenBoundary({ children: "Nội dung", ...props });
  boundary.state = ScreenBoundary.getDerivedStateFromError();
  return renderToStaticMarkup(<>{boundary.render()}</>);
};

describe("ScreenBoundary", () => {
  it("hiện nội dung khi không lỗi", () => {
    expect(renderToStaticMarkup(<ScreenBoundary>Nội dung</ScreenBoundary>)).toBe("Nội dung");
  });

  it("báo lỗi và cho tải lại trang", () => {
    expect(failed()).toContain("Chưa mở được trang này. Bạn tải lại trang nhé.");
    expect(failed()).toContain("Tải lại trang");
    expect(failed()).toContain('role="alert"');
    expect(failed()).not.toContain("Thoát");
  });

  it("phủ kín màn hình và có nút Thoát khi được truyền onExit", () => {
    expect(failed({ onExit: () => {} })).toContain("Thoát");
    expect(failed({ onExit: () => {} })).toContain('class="kid"');
  });
});
