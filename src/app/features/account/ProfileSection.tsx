"use client";

import PasswordInput from "@/app/components/PasswordInput";
import { useAccessLookup } from "@/app/features/staff/staffAccess";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { ImagePlus, Mail, Save, Trash2, X } from "lucide-react";
import PartnerBadge from "@/app/components/PartnerBadge";
import PartnerSeal from "@/app/components/PartnerSeal";
import { showToast } from "@/app/lib/toast";
import { useAuth } from "@/app/context/AuthContext";
import { accountService } from "@/app/services/accountService";

const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];
const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const ROLE: Record<string, string> = { User: "Phụ huynh", Administrator: "Quản trị viên", ContentCreator: "Người tạo nội dung", Moderator: "Kiểm duyệt viên" };
type Note = { ok: boolean; text: string } | null;

/** Luồng 1 Bước 1.1b — sửa họ tên, ảnh đại diện (chọn ảnh từ máy); đổi email bằng mã xác thực gửi tới email mới (chỉ Phụ huynh). */
export default function ProfileSection() {
  const { user, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const fileRef = useRef<HTMLInputElement>(null);
  const [aNote, setANote] = useState<Note>(null);
  const [note, setNote] = useState<Note>(null);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState({ password: "", next: "", otp: "", sent: false });
  const [eNote, setENote] = useState<Note>(null);
  const [emailOpen, setEmailOpen] = useState(false);
  const closeEmail = () => { setEmailOpen(false); setEmail({ password: "", next: "", otp: "", sent: false }); setENote(null); };
  const canSelf = useAccessLookup()("account.self.manage").state !== "Hidden";
  const isParent = user?.role === "User" && canSelf;
  const dirty = fullName.trim() !== (user?.fullName ?? "");
  // Nhà sáng tạo đối tác: ảnh đại diện viền vàng, ô "Loại tài khoản" có huy hiệu.
  // Đối tác: vòng vàng và dấu tích vẽ bằng khung bọc ngoài, nên ảnh không cần viền riêng.
  const avatarBorder = user?.isPartner ? "none" : "2px solid var(--line)";

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNote(null);
    const r = await accountService.updateProfile({ fullName, avatarUrl: user?.avatarUrl });
    setBusy(false);
    setNote({ ok: r.success, text: r.success ? "Đã lưu thông tin." : r.message });
    if (r.success) await refreshProfile();
  };

  const pickAvatar = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!AVATAR_TYPES.includes(file.type)) { setANote({ ok: false, text: "Ảnh đại diện chỉ nhận JPG, PNG hoặc WebP." }); return; }
    if (file.size > AVATAR_MAX_BYTES) { setANote({ ok: false, text: "Ảnh đại diện phải nhỏ hơn 2 MB." }); return; }
    setBusy(true);
    setANote(null);
    const r = await accountService.uploadAvatar(file);
    setBusy(false);
    setANote({ ok: r.success, text: r.success ? "Đã cập nhật ảnh đại diện." : r.message });
    if (r.success) await refreshProfile();
  };

  const removeAvatar = async () => {
    setBusy(true);
    setANote(null);
    const r = await accountService.removeAvatar();
    setBusy(false);
    setANote({ ok: r.success, text: r.success ? "Đã gỡ ảnh đại diện." : r.message });
    if (r.success) await refreshProfile();
  };

  const requestEmail = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.next.trim())) { setENote({ ok: false, text: "Email mới chưa đúng định dạng." }); return; }
    setBusy(true);
    setENote(null);
    const r = await accountService.requestEmailChange(email.password, email.next);
    setBusy(false);
    setENote({ ok: r.success, text: r.success ? `Đã gửi mã xác thực tới ${email.next.trim()}. Email chỉ đổi sau khi bạn nhập mã.` : r.message });
    if (r.success) setEmail({ ...email, password: "", sent: true });
  };

  const confirmEmail = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setENote(null);
    const r = await accountService.confirmEmailChange(email.otp);
    setBusy(false);
    if (!r.success) { setENote({ ok: false, text: r.message }); return; }
    closeEmail();
    showToast("Đã đổi email. Lần sau hãy đăng nhập bằng email mới.");
    await refreshProfile();
  };

  return (
    <>
      <form className="sec" style={{ gap: 10 }} onSubmit={saveProfile}>
        <h3 className="display" style={{ margin: 0 }}>Thông tin</h3>
        <div className="kv">
          <div><small>Tên đăng nhập</small><b>{user?.username || "—"}</b></div>
          <div><small>Email</small><b>{user?.email || "—"}</b></div>
          <div><small>Loại tài khoản</small><b>{ROLE[user?.role ?? ""] ?? user?.role}{user?.isPartner && <> <PartnerBadge /></>}</b></div>
        </div>
        <label className="field"><span className="lbl">Họ và tên</span>
          <input className="inp" required maxLength={100} value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" /></label>
        <div className="field">
          <span className="lbl">Ảnh đại diện (không bắt buộc)</span>
          <div className="row" style={{ gap: 14, alignItems: "center" }}>
            <span className={user?.isPartner ? "partner-ring partner-ring-lg" : undefined} style={{ display: "inline-grid", flex: "none" }}>
              {user?.avatarUrl
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={user.avatarUrl} alt="Ảnh đại diện" width={72} height={72} style={{ width: 72, height: 72, borderRadius: "50%", objectFit: "cover", border: avatarBorder }} />
                : <span aria-hidden="true" className="display" style={{ width: 72, height: 72, borderRadius: "50%", display: "grid", placeItems: "center", background: "var(--surface-2)", border: avatarBorder, fontSize: "var(--fs-2xl)" }}>{(user?.fullName ?? user?.username ?? "?").trim().charAt(0).toUpperCase()}</span>}
              {user?.isPartner && <PartnerSeal />}
            </span>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="Chọn ảnh đại diện" onChange={(e) => void pickAvatar(e)} />
            <button type="button" className="btn btn-s" disabled={busy} onClick={() => fileRef.current?.click()}><ImagePlus className="ic" />Chọn ảnh</button>
            {user?.avatarUrl && <button type="button" className="btn btn-g" disabled={busy} onClick={() => void removeAvatar()}><Trash2 className="ic" />Gỡ ảnh</button>}
          </div>
          <small className="muted">JPG, PNG hoặc WebP, tối đa 2 MB.</small>
          {aNote && <div className={`notice ${aNote.ok ? "ok" : "err"}`} role="status">{aNote.text}</div>}
        </div>
        {note && <div className={`notice ${note.ok ? "ok" : "err"}`} role="status">{note.text}</div>}
        <button className="btn btn-s" style={{ width: "fit-content" }} disabled={busy || !dirty || !fullName.trim()}><Save className="ic" />Lưu thông tin</button>
      </form>

      {isParent && (
        <section className="sec" style={{ gap: 10 }}>
          <div className="row">
            <h3 className="display grow" style={{ margin: 0 }}>Email</h3>
            <button className="btn btn-s" onClick={() => setEmailOpen(true)}><Mail className="ic" />Đổi</button>
          </div>
        </section>
      )}

      {isParent && emailOpen && (
        <div className="dlg-backdrop confirm-backdrop" role="dialog" aria-modal="true" aria-label="Đổi email" onClick={(e) => { if (e.target === e.currentTarget) closeEmail(); }}>
          <div className="dlg" style={{ gap: 12, width: "min(440px, 100%)" }}>
            <div className="row"><b className="display grow" style={{ fontSize: "var(--fs-lg)" }}>Đổi email</b><button type="button" className="btn btn-g" aria-label="Đóng" onClick={closeEmail}><X className="ic" /></button></div>
            {!email.sent ? (
              <form className="sec" style={{ gap: 10 }} onSubmit={requestEmail}>
                <label className="field"><span className="lbl">Email mới</span>
                  <input className="inp" type="email" required value={email.next} onChange={(e) => setEmail({ ...email, next: e.target.value })} autoComplete="email" /></label>
                <label className="field"><span className="lbl">Mật khẩu hiện tại</span>
                  <PasswordInput className="inp" required value={email.password} onChange={(e) => setEmail({ ...email, password: e.target.value })} autoComplete="current-password" /></label>
                {eNote && <div className={`notice ${eNote.ok ? "ok" : "err"}`} role="status">{eNote.text}</div>}
                <div className="row" style={{ justifyContent: "flex-end" }}>
                  <button type="button" className="btn btn-g" onClick={closeEmail}><X className="ic" />Hủy</button>
                  <button className="btn btn-p" disabled={busy}><Mail className="ic" />Gửi mã</button>
                </div>
              </form>
            ) : (
              <form className="sec" style={{ gap: 10 }} onSubmit={confirmEmail}>
                <label className="field"><span className="lbl">Mã xác thực gửi tới {email.next.trim()}</span>
                  <input className="inp" required autoFocus inputMode="numeric" maxLength={6} autoComplete="one-time-code" value={email.otp}
                    onChange={(e) => setEmail({ ...email, otp: e.target.value.replace(/D/g, "") })} style={{ letterSpacing: 6, textAlign: "center", maxWidth: 200 }} /></label>
                {eNote && <div className={`notice ${eNote.ok ? "ok" : "err"}`} role="status">{eNote.text}</div>}
                <div className="row" style={{ justifyContent: "flex-end" }}>
                  <button type="button" className="btn btn-g" disabled={busy} onClick={closeEmail}><X className="ic" />Hủy</button>
                  <button className="btn btn-p" disabled={busy || email.otp.length !== 6}>Xác nhận</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
