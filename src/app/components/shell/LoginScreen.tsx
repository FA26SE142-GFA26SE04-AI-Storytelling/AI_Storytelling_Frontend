"use client";

import { authScreenHref, readAuthScreenMode, type AuthScreenMode } from "@/app/lib/authLocation";
import PasswordInput from "@/app/components/PasswordInput";
import "@/app/styles/components/shell/login.css";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ScanQrCode } from "lucide-react";
import Frog from "@/app/components/brand/Frog";
import PondBackdrop from "@/app/components/brand/PondBackdrop";
import { useAuth } from "@/app/context/AuthContext";
import { useRiseIn } from "@/app/lib/motion";
import { accountService } from "@/app/services/accountService";
import { authService } from "@/app/services/authService";
import { passwordProblem } from "@/app/lib/guardian";
import KidQrScanner from "@/app/features/kid/KidQrScanner";


type Mode = AuthScreenMode;

/**
 * Chỉ trùng email mới nghĩa là người nộp đã có tài khoản ("Email '…' đã được sử dụng trong hệ thống.").
 * Trùng tên đăng nhập ("Tên đăng nhập '…' đã tồn tại.") có thể là của người khác: để họ đổi tên, không gợi ý đăng nhập.
 */
export const isDuplicateAccount = (text?: string | null) => !!text && /đã được sử dụng trong hệ thống/i.test(text);

const TITLES: Record<Mode, string> = {
  login: "Chào mừng trở lại",
  register: "Tạo tài khoản Taletale",
  verify: "Xác thực email",
  forgot: "Quên mật khẩu",
  reset: "Đặt mật khẩu mới",
  creator: "Đăng ký làm nhà sáng tạo nội dung",
  activate: "Kích hoạt tài khoản vận hành",
};
const SUBMIT_LABELS: Record<Mode, string> = { login: "Đăng nhập", register: "Đăng ký", verify: "Xác thực", forgot: "Gửi hướng dẫn", reset: "Đổi mật khẩu", creator: "Nộp đơn", activate: "Kích hoạt" };

/**
 * Link trong email được next.config.ts chuyển về "/" kèm tham số:
 * ?auth=verify&token=...&email=... → xác thực email
 * ?auth=reset&token=...&email=...  → đặt mật khẩu mới (email Backend gửi dạng ?auth=reset#email=...&token=...;
 *                                     không có link thì người dùng dán mã vào ô "Mã đặt lại mật khẩu")
 * ?auth=forgot | signup | signin | creator → mở đúng biểu mẫu
 */


/**
 * `initialMode`: mở thẳng biểu mẫu đăng nhập hoặc đăng ký (từ trang giới thiệu). `onHome`: có thì hiện nút về trang giới thiệu.
 * `onKidCode`: có thì hiện lối "Bé quét mã QR" — đọc được mã Easy Login thì đưa bé vào chế độ của bé.
 */
export default function LoginScreen({ initialMode = "login", onHome, onKidCode }: { initialMode?: "login" | "register"; onHome?: () => void; onKidCode?: (code: string) => void } = {}) {
  const [scan, setScan] = useState(false);
  const cardRef = useRiseIn<HTMLFormElement>(":scope > *", []);
  const { login, register, forgotPassword, resetPassword, backendOnline, backendStatusMessage } = useAuth();
  const [cr, setCr] = useState({ intro: "", portfolio: "", commit: false });
  const [mode, setMode] = useState<Mode>(initialMode);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // Đơn Creator bị từ chối vẫn giữ tài khoản: đăng ký lại báo trùng, cần đăng nhập để nộp lại đơn.
  const [creatorExists, setCreatorExists] = useState(false);
  // Khớp thời gian chờ gửi lại 60s của Backend, tránh bấm liên tục chạm giới hạn chung của các thao tác đăng nhập.
  const [resendWait, setResendWait] = useState(0);
  useEffect(() => {
    if (resendWait <= 0) return;
    const t = window.setTimeout(() => setResendWait((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resendWait]);
  const [f, setF] = useState({ identifier: "", password: "", username: "", email: "", fullName: "", confirm: "", token: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    const syncFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      // Email đặt lại mật khẩu gắn email + mã vào fragment (#email=...&token=...) để không lộ qua log/referrer.
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const hashToken = hash.get("token");
      if (hashToken) window.history.replaceState(null, "", window.location.pathname + window.location.search);
      setMode(readAuthScreenMode(window.location.pathname, params, initialMode));
      setF((cur) => ({ ...cur, email: params.get("email") ?? (hashToken ? hash.get("email") : null) ?? cur.email, token: params.get("token") ?? params.get("resetToken") ?? hashToken ?? "" }));
    };
    const onPopState = () => { syncFromUrl(); setMsg(null); };
    syncFromUrl();
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [initialMode]);

  const go = (next: Mode) => {
    setMode(next);
    setMsg(null);
    setCreatorExists(false);
    const href = authScreenHref(next, window.location.href);
    if (href !== window.location.pathname + window.location.search + window.location.hash) {
      window.history.pushState(null, "", href);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMsg(null);
    setCreatorExists(false);
    try {
      if (mode === "login") {
        const r = await login({ identifier: f.identifier.trim(), password: f.password });
        if (!r.success) setMsg({ ok: false, text: r.message });
      } else if (mode === "creator") {
        const problem = cr.intro.trim().length < 20 ? "Giới thiệu bản thân cần ít nhất 20 ký tự." : passwordProblem(f.password) ?? (f.password !== f.confirm ? "Mật khẩu nhập lại chưa khớp." : !cr.commit ? "Hãy xác nhận cam kết trước khi nộp đơn." : null);
        if (problem) { setMsg({ ok: false, text: problem }); return; }
        const r = await authService.registerCreator({ username: f.username.trim(), email: f.email.trim(), fullName: f.fullName.trim(), password: f.password, confirmPassword: f.confirm, introduction: cr.intro.trim(), portfolioUrl: cr.portfolio.trim() || null });
        if (r.success) { go("verify"); setMsg({ ok: true, text: `Đã nộp đơn. Nhập mã xác thực đã gửi tới ${f.email.trim()}, sau đó quản trị viên sẽ xét duyệt đơn của bạn.` }); }
        else {
          const text = r.errors?.[0] ?? r.message;
          setMsg({ ok: false, text });
          setCreatorExists(isDuplicateAccount(text));
        }
      } else if (mode === "register") {
        const problem = passwordProblem(f.password) ?? (f.password !== f.confirm ? "Mật khẩu nhập lại chưa khớp." : null);
        if (problem) { setMsg({ ok: false, text: problem }); return; }
        const r = await register({ username: f.username.trim(), email: f.email.trim(), fullName: f.fullName.trim(), password: f.password, confirmPassword: f.confirm });
        if (r.success) { go("verify"); setMsg({ ok: true, text: `Đã tạo tài khoản. Nhập mã xác thực đã gửi tới ${f.email.trim()} để hoàn tất đăng ký.` }); }
        else setMsg({ ok: false, text: r.message });
      } else if (mode === "verify") {
        const r = await accountService.verifyEmail(f.email.trim(), f.token.trim());
        if (r.success) { go("login"); setF((cur) => ({ ...cur, identifier: cur.email, token: "" })); setMsg({ ok: true, text: "Đã xác thực email. Bạn có thể đăng nhập." }); }
        else setMsg({ ok: false, text: r.message });
      } else if (mode === "activate") {
        const problem = passwordProblem(f.password) ?? (f.password !== f.confirm ? "Mật khẩu nhập lại chưa khớp." : !cr.commit ? "Hãy xác nhận cam kết trước khi kích hoạt." : null);
        if (problem) { setMsg({ ok: false, text: problem }); return; }
        const r = await accountService.activateStaff({ email: f.email.trim(), inviteToken: f.token.trim(), newPassword: f.password, confirmPassword: f.confirm, commitmentAccepted: true });
        if (r.success) { go("login"); setF((cur) => ({ ...cur, identifier: cur.email, password: "", confirm: "", token: "" })); setMsg({ ok: true, text: "Đã kích hoạt tài khoản. Hãy đăng nhập; lần đầu bạn sẽ thiết lập xác thực hai bước." }); }
        else setMsg({ ok: false, text: r.message });
      } else if (mode === "forgot") {
        const r = await forgotPassword({ email: f.email.trim() });
        if (r.success) { go("reset"); setF((cur) => ({ ...cur, token: "", password: "", confirm: "" })); setMsg({ ok: true, text: `Nếu email đã đăng ký, mã đặt lại mật khẩu sẽ được gửi tới ${f.email.trim()}. Bấm nút trong email hoặc dán mã vào ô dưới đây.` }); }
        else setMsg({ ok: false, text: r.message });
      } else {
        if (!f.token.trim()) { setMsg({ ok: false, text: "Hãy nhập mã đặt lại mật khẩu trong email." }); return; }
        const problem = passwordProblem(f.password) ?? (f.password !== f.confirm ? "Mật khẩu nhập lại chưa khớp." : null);
        if (problem) { setMsg({ ok: false, text: problem }); return; }
        const r = await resetPassword({ email: f.email.trim(), resetToken: f.token.trim(), newPassword: f.password, confirmPassword: f.confirm });
        if (r.success) { go("login"); setMsg({ ok: true, text: "Đã đổi mật khẩu. Hãy đăng nhập bằng mật khẩu mới." }); }
        else setMsg({ ok: false, text: r.message });
      }
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (!f.email.trim()) { setMsg({ ok: false, text: "Hãy nhập email đã đăng ký." }); return; }
    setBusy(true);
    const r = await accountService.resendVerificationEmail(f.email.trim());
    setBusy(false);
    if (r.success) setResendWait(60);
    setMsg({ ok: r.success, text: r.success ? "Nếu email đã đăng ký và chưa xác thực, mã mới sẽ được gửi trong ít phút." : r.message });
  };

  const needsPassword = mode !== "forgot" && mode !== "verify";
  const needsConfirm = mode === "register" || mode === "reset" || mode === "creator" || mode === "activate";
  const isRegistration = mode === "register" || mode === "creator";

  return (
    <div className={isRegistration ? "login-wrap login-wrap--register" : "login-wrap"}>
      <PondBackdrop />
      {onHome && <button type="button" className="btn btn-g login-home" onClick={onHome}>← Trang giới thiệu</button>}
      <form ref={cardRef} className={isRegistration ? "login-card login-card--register" : "login-card"} onSubmit={submit}>
        <span className="login-frog"><Frog size={isRegistration ? 64 : 110} mood="happy" /></span>
        <h1 className="display">{TITLES[mode]}</h1>
        <p className="sub login-description">Nền tảng kể chuyện AI an toàn cho trẻ em, có phụ huynh đồng hành.</p>

        {(mode === "register" || mode === "creator") && (
          <label className="field"><span className="lbl">Họ và tên</span><input className="inp" required value={f.fullName} onChange={set("fullName")} autoComplete="name" /></label>
        )}
        {(mode === "register" || mode === "creator") && (
          <label className="field"><span className="lbl">Tên đăng nhập</span><input className="inp" required value={f.username} onChange={set("username")} autoComplete="username" /></label>
        )}
        {mode === "login"
          ? <label className="field"><span className="lbl">Email hoặc tên đăng nhập</span><input className="inp" required value={f.identifier} onChange={set("identifier")} autoComplete="username" /></label>
          : <label className={mode === "register" ? "field login-field-wide" : "field"}><span className="lbl">Email</span><input className="inp" type="email" required value={f.email} onChange={set("email")} autoComplete="email" /></label>}
        {mode === "reset" && (
          <label className="field"><span className="lbl">Mã đặt lại mật khẩu trong email</span><input className="inp" required value={f.token} onChange={set("token")} autoComplete="one-time-code" inputMode="numeric" placeholder="6 chữ số" spellCheck={false} /></label>
        )}
        {mode === "creator" && (
          <>
            <label className="field"><span className="lbl">Link hồ sơ năng lực (không bắt buộc)</span><input className="inp" type="url" maxLength={500} value={cr.portfolio} onChange={(e) => setCr({ ...cr, portfolio: e.target.value })} placeholder="https://" /></label>
            <label className="field login-field-wide"><span className="lbl">Giới thiệu bản thân ({cr.intro.length}/1000)</span><textarea className="inp" rows={3} minLength={20} maxLength={1000} required value={cr.intro} onChange={(e) => setCr({ ...cr, intro: e.target.value })} placeholder="Kinh nghiệm viết, biên tập hoặc dạy học cho trẻ em (ít nhất 20 ký tự)" /></label>
          </>
        )}
        {needsPassword && (
          <>
            <label className="field"><span className="lbl">{mode === "reset" || mode === "activate" ? "Mật khẩu mới" : "Mật khẩu"}</span>
              <PasswordInput className="inp" required value={f.password} onChange={set("password")} autoComplete={mode === "login" ? "current-password" : "new-password"} /></label>
            {mode === "login" && (
              <div className="login-pw-row">
                {onKidCode && <button type="button" className="login-qr" onClick={() => setScan(true)}><ScanQrCode size={16} aria-hidden />Bé quét mã QR</button>}
                <button type="button" className="login-forgot" onClick={() => go("forgot")}>Quên mật khẩu?</button>
              </div>
            )}
          </>
        )}
        {needsConfirm && (
          <label className="field"><span className="lbl">Nhập lại mật khẩu</span><PasswordInput className="inp" required value={f.confirm} onChange={set("confirm")} autoComplete="new-password" /></label>
        )}
        {needsConfirm && <p className="sub">Ít nhất 8 ký tự, có cả chữ và số.</p>}
        {mode === "verify" && (
          <label className="field"><span className="lbl">Mã xác thực trong email</span><input className="inp" required value={f.token} onChange={set("token")} autoComplete="one-time-code" inputMode="numeric" /></label>
        )}
        {mode === "activate" && (
          <>
            <label className="field"><span className="lbl">Mã mời trong email</span><input className="inp" required value={f.token} onChange={set("token")} autoComplete="off" spellCheck={false} /></label>
            <p className="sub">Mã có hiệu lực 72 giờ và chỉ dùng được một lần. Hết hạn thì nhờ quản trị viên gửi lại lời mời.</p>
            <label className="row" style={{ alignItems: "flex-start", fontSize: "var(--fs-sm)" }}>
              <input type="checkbox" checked={cr.commit} onChange={(e) => setCr({ ...cr, commit: e.target.checked })} style={{ marginTop: 3 }} />
              <span>Tôi cam kết bảo mật dữ liệu trẻ em và tuân thủ quy tắc kiểm duyệt nội dung của nền tảng.</span>
            </label>
          </>
        )}

        {mode === "creator" && (
          <label className="row" style={{ alignItems: "flex-start", fontSize: "var(--fs-sm)" }}>
            <input type="checkbox" checked={cr.commit} onChange={(e) => setCr({ ...cr, commit: e.target.checked })} style={{ marginTop: 3 }} />
            <span>Tôi cam kết bảo mật dữ liệu trẻ em, chỉ đăng nội dung do tôi sáng tác hoặc có quyền phát hành, và tuân thủ quy tắc nội dung của nền tảng.</span>
          </label>
        )}
        {msg && <div className={`notice ${msg.ok ? "ok" : "err"}`} role="alert">{msg.text}</div>}
        {mode === "creator" && creatorExists && (
          <p className="login-alt">Đã từng nộp đơn bằng thông tin này? Tài khoản vẫn được giữ, kể cả khi đơn chưa được duyệt.{" "}
            <button type="button" onClick={() => { go("login"); setF((cur) => ({ ...cur, identifier: cur.email.trim(), password: "", confirm: "" })); }}>Đăng nhập để xem kết quả và nộp lại đơn</button>
          </p>
        )}
        {backendOnline === false && <div className="notice err" role="status">{backendStatusMessage}</div>}

        <button className="btn btn-p btn-c" style={{ padding: 10 }} disabled={busy}>{busy ? "Đang xử lý…" : SUBMIT_LABELS[mode]}</button>

        {mode === "login" ? (
          <>
            <p className="login-alt">Chưa có tài khoản? <button type="button" onClick={() => go("register")}>Tạo tài khoản</button></p>
            <p className="login-alt small">Đã đăng ký nhưng chưa nhận mã? <button type="button" onClick={() => go("verify")}>Xác thực email</button></p>
            {/* Lối vào của đội ngũ: tách riêng, nhỏ hơn, để phụ huynh không bị rối. */}
            <div className="login-staff">
              <span>Dành cho đội ngũ nội dung</span>
              <div>
                <button type="button" onClick={() => go("creator")}>Đăng ký làm nhà sáng tạo nội dung</button>
              </div>
            </div>
          </>
        ) : (
          <div className="login-links">
            {mode === "verify" && <button type="button" disabled={busy || resendWait > 0} onClick={() => void resend()}>{resendWait > 0 ? `Gửi lại (${resendWait}s)` : "Gửi lại mã"}</button>}
            {mode === "register" && <button type="button" onClick={() => go("creator")}>Đăng ký làm nhà sáng tạo nội dung</button>}
            {mode === "creator" && <button type="button" onClick={() => go("register")}>Đăng ký tài khoản phụ huynh</button>}
            {mode === "reset" && <button type="button" onClick={() => go("forgot")}>Gửi lại mã</button>}
            <button type="button" onClick={() => go("login")}>Quay lại đăng nhập</button>
          </div>
        )}
        {isRegistration && <Link className="login-policy" href="/policy" target="_blank" rel="noopener">Chính sách</Link>}
      </form>
      {scan && onKidCode && <KidQrScanner onCode={(code) => { setScan(false); onKidCode(code); }} onClose={() => setScan(false)} />}
    </div>
  );
}
