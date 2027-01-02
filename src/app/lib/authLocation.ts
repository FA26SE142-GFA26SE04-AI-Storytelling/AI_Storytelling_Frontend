/** URL contract shared by authentication forms and browser history navigation. */
export type AuthScreenMode = "login" | "register" | "verify" | "forgot" | "reset" | "creator" | "activate";

export function readAuthScreenMode(pathname: string, params: URLSearchParams, fallback: AuthScreenMode = "login"): AuthScreenMode {
  const auth = params.get("auth");
  if (auth === "verify" || auth === "activate" || auth === "creator") return auth;
  if (params.get("token") || params.get("resetToken") || auth === "reset") return "reset";
  if (auth === "forgot") return "forgot";
  if (auth === "signup") return "register";
  if (auth === "signin") return "login";
  if (pathname === "/register") return "register";
  if (pathname === "/login") return "login";
  return fallback;
}

/** Trang chủ chuyển link xác thực sang đúng trang; giữ phần sau dấu # vì email gắn email + mã ở đó. */
export function authRedirectFromHome(search: string, hash: string): string | null {
  const params = new URLSearchParams(search);
  const auth = params.get("auth");
  if (!auth && !params.get("token") && !params.get("resetToken")) return null;
  return `${auth === "signup" ? "/register" : "/login"}${search}${hash}`;
}

/** Email + mã từ link: email đặt lại mật khẩu dùng #token, email mời nhân sự dùng #inviteToken, link cũ dùng query. */
export function readAuthLinkCredentials(params: URLSearchParams, hash: string): { email: string | null; token: string | null; fromHash: boolean } {
  const fragment = new URLSearchParams(hash.replace(/^#/, ""));
  const hashToken = fragment.get("token") || fragment.get("inviteToken");
  return {
    email: params.get("email") ?? (hashToken ? fragment.get("email") : null),
    token: params.get("token") ?? params.get("resetToken") ?? hashToken,
    fromHash: !!hashToken,
  };
}

/** Explicit form switches discard credentials from email links, preserving return context. */
export function authScreenHref(mode: AuthScreenMode, currentHref: string): string {
  const current = new URL(currentHref, "http://localhost");
  for (const key of ["auth", "token", "resetToken", "email"]) current.searchParams.delete(key);
  current.pathname = mode === "register" ? "/register" : "/login";
  if (mode !== "login" && mode !== "register") current.searchParams.set("auth", mode);
  return `${current.pathname}${current.search}${current.hash}`;
}
