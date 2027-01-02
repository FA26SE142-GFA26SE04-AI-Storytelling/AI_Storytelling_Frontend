import { describe, expect, it } from "vitest";
import { authRedirectFromHome, authScreenHref, readAuthLinkCredentials, readAuthScreenMode } from "@/app/lib/authLocation";

describe("authentication location", () => {
  it("uses the current path after Back/Forward, even if the mounted form started elsewhere", () => {
    expect(readAuthScreenMode("/login", new URLSearchParams(), "register")).toBe("login");
    expect(readAuthScreenMode("/register", new URLSearchParams(), "login")).toBe("register");
  });
  it.each(["verify", "reset", "forgot", "creator", "activate"] as const)("restores the %s form on reload", (mode) => {
    const href = authScreenHref(mode, "https://taletale.site/register");
    const url = new URL(href, "https://taletale.site");
    expect(readAuthScreenMode(url.pathname, url.searchParams)).toBe(mode);
  });
  it("preserves email link priorities and legacy signup/reset links", () => {
    expect(readAuthScreenMode("/login", new URLSearchParams("auth=verify&token=sample"))).toBe("verify");
    expect(readAuthScreenMode("/login", new URLSearchParams("auth=activate&token=sample"))).toBe("activate");
    expect(readAuthScreenMode("/", new URLSearchParams("auth=signup"))).toBe("register");
    expect(readAuthScreenMode("/login", new URLSearchParams("resetToken=sample"))).toBe("reset");
  });
  it("switches register/login paths without leaking email-link credentials or losing return context", () => {
    expect(authScreenHref("login", "https://taletale.site/register?auth=reset&email=sample&token=sample&resetToken=sample&storyId=47#studio")).toBe("/login?storyId=47#studio");
    expect(authScreenHref("register", "https://taletale.site/login?auth=forgot")).toBe("/register");
  });
});

// Backend gắn email + mã sau dấu # (ResendEmailSender); trang chủ phải giữ phần này khi chuyển sang form.
describe("links in emails", () => {
  const open = (href: string) => {
    const home = new URL(href, "https://taletale.site");
    const target = authRedirectFromHome(home.search, home.hash);
    const form = new URL(target ?? "/", "https://taletale.site");
    return { path: form.pathname, mode: readAuthScreenMode(form.pathname, form.searchParams), ...readAuthLinkCredentials(form.searchParams, form.hash) };
  };
  it("fills the staff activation form from the invitation link", () => {
    expect(open("/?auth=activate#email=qa.mod%40example.com&inviteToken=a%2Bb%2Fc%3D")).toEqual({
      path: "/login", mode: "activate", email: "qa.mod@example.com", token: "a+b/c=", fromHash: true,
    });
  });
  it("fills the new password form from the reset link", () => {
    expect(open("/?auth=reset#email=parent1%40example.com&token=123456")).toEqual({
      path: "/login", mode: "reset", email: "parent1@example.com", token: "123456", fromHash: true,
    });
  });
  it("keeps the older links that carry the code in the query", () => {
    expect(open("/?auth=verify&token=sample&email=a%40example.com")).toMatchObject({ mode: "verify", email: "a@example.com", token: "sample", fromHash: false });
    expect(open("/?resetToken=sample")).toMatchObject({ mode: "reset", token: "sample" });
  });
  it("opens the sign-up page and leaves other home links alone", () => {
    expect(authRedirectFromHome("?auth=signup", "")).toBe("/register?auth=signup");
    expect(authRedirectFromHome("", "#top")).toBeNull();
    expect(readAuthLinkCredentials(new URLSearchParams(), "#top")).toEqual({ email: null, token: null, fromHash: false });
  });
});
