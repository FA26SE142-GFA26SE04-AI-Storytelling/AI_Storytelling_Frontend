"use client";
import { confirmDialog } from "@/app/lib/confirm";

import "@/app/styles/features/safety/safety.css";
import "@/app/styles/features/children/children.css";
import { useCallback, useEffect, useState, useRef } from "react";
import { BookOpen, Clock, FileCheck, Inbox, ShieldCheck, Sparkles, Mic, Trash2 } from "lucide-react";
import Dialog from "@/app/components/Dialog";
import IconButton from "@/app/components/IconButton";
import { showToast } from "@/app/lib/toast";
import { childProfileService } from "@/app/services/childProfileService";
import type { ApprovalMode, ContentCategory, LearningProfile, PolicyRule, SafetyPolicy } from "@/app/types/childProfile";
import { useWorkspaceData } from "@/app/context/WorkspaceDataContext";
import type { ChildProfile } from "@/app/types/childProfile";
import { useRiseIn } from "@/app/lib/motion";
import { LEVEL_MODE_STORY_CAP, defaultReadingLevel, effectiveStoryLength, fmtDate, presetBlocked, storyLengthFor, storyLengthRange, storyLengthUpperBound } from "@/app/lib/guardian";
import { CategoryRules, ConsentBlock, FavoriteConflictsNotice, keptPolicyFields, normalizeRule, rulesToRequest } from "@/app/features/children/SafetyBlocks";
import { useMyRole } from "@/app/features/children/useMyRole";
import { profileLifecycleService } from '@/app/services/profileLifecycleService';
import { CHILD_FEATURE_TOGGLES, readChildFeatures, type ChildFeatureFlags } from "./childFeatures";
import StorytellingSettingsSection, { AiConsentRenewal } from "./StorytellingSettingsSection";
import { saveFailure } from "./autoSave";
import { learningFrom, learningRequest } from "@/app/features/children/LearningForm";
import { allowTopics, describeTopicChanges, favoriteConflicts } from "@/app/features/children/topicRules";
import { AI_INTENT_CONSENT, AI_INTENT_CONSENT_VERSION, AI_INTENT_LABEL, aiConsentNeedsRenewal, childPreferenceSummary, readStorytellingSettings, storytellingRequest, type StorytellingSettings } from "./storytellingSettings";

const MODES: { id: ApprovalMode; b: string; s: string }[] = [
  { id: "AlwaysManual", b: "Luôn cần duyệt", s: "Mọi truyện AI tạo đều vào hàng chờ. Khuyên dùng cho trẻ nhỏ." },
  { id: "AutoPublishOnThreshold", b: "Tự duyệt khi đạt ngưỡng an toàn", s: "Truyện đạt điểm an toàn và độ khó theo chính sách được giao ngay, truyện còn lại vào hàng chờ." },
];
const NAV = [
  { id: "s-mode", label: "Chế độ duyệt", icon: Inbox },
  { id: "s-topic", label: "Chủ đề được đọc", icon: ShieldCheck },
  { id: "s-limit", label: "Giới hạn và quyền", icon: Clock },
  { id: "s-feature", label: "Tính năng cho bé", icon: Sparkles },
  { id: "s-story", label: "Kể chuyện", icon: BookOpen },
  { id: "s-consent", label: "Đồng ý của phụ huynh", icon: FileCheck },
];
/** Điều khoản (e): Backend bắt Owner đồng ý khi bật giọng nói lần đầu. */
const VOICE_CONSENT = "Khi bật giọng nói, giọng của bé lúc đọc to, kể lại truyện và gửi lời cho bố mẹ được lưu lại để bạn nghe lại; bạn xoá được bất cứ lúc nào.";

/** Thanh kéo ngưỡng 0–100; null = để hệ thống dùng mức mặc định. */
function ScoreSlider({ label, value, fallback, disabled, onChange }: { label: string; value: number | null; fallback: number; disabled: boolean; onChange: (v: number | null) => void }) {
  return (
    <div className="field" style={{ marginTop: 10 }}>
      <span className="lbl row" style={{ justifyContent: "space-between" }}>{label}
        <span className="row" style={{ gap: 8 }}>
          <b style={{ color: "var(--text)" }}>{value === null ? "Mặc định" : value}</b>
          {value !== null && <button type="button" className="btn btn-g" disabled={disabled} onClick={() => onChange(null)}>Về mặc định</button>}
        </span>
      </span>
      <input type="range" className="range" disabled={disabled} min={0} max={100} step={5} value={value ?? fallback} onChange={(e) => onChange(+e.target.value)} aria-label={label} />
    </div>
  );
}

function Toggle({ on, label, hint, disabled, strong, onChange }: { on: boolean; label: string; hint: string; disabled?: boolean; strong?: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className={`trow${strong ? " strong" : ""}`} title={hint}><span>{label}<small>{hint}</small></span>
      <button type="button" className={`tog${on ? " on" : ""}`} disabled={disabled} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} /></div>
  );
}

/** Luồng 1 Bước 1.4 — cài đặt an toàn của bé. */
export default function SafetyWorkspace({ child }: { child: ChildProfile | null }) {
  const { reloadChildren } = useWorkspaceData();
  // Mặc định chỉ Owner sửa được; người giám sát khác cần quyền "Sửa cài đặt an toàn" (BR-1.8). Kiểm tra lại mỗi lần đổi bé.
  const role = useMyRole(child);
  const canEdit = !!role?.can("ManageSafetySettings");
  const isOwner = !!role?.isOwner;
  const [cats, setCats] = useState<ContentCategory[]>([]);
  const [policy, setPolicy] = useState<SafetyPolicy | null>(null);
  const [mode, setMode] = useState<ApprovalMode>("AlwaysManual");
  const [rules, setRules] = useState<Record<number, PolicyRule | undefined>>({});
  const [len, setLen] = useState(2000);
  // Độ dài truyện: false = theo mức đọc (số tự đổi), true = phụ huynh tự chỉnh `len`.
  const [lenCustom, setLenCustom] = useState(false);
  const [level, setLevel] = useState(1);
  /** Hồ sơ học tập của bé, để báo chủ đề yêu thích mà bé không đọc được. */
  const [learning, setLearning] = useState<LearningProfile | null>(null);
  const [removingFavorites, setRemovingFavorites] = useState(false);
  const [gate, setGate] = useState(true);
  const [interactive, setInteractive] = useState(true);
  const [features, setFeatures] = useState<ChildFeatureFlags>(() => readChildFeatures(null));
  const [consent, setConsent] = useState(false);
  const [safetyTh, setSafetyTh] = useState<number | null>(null);
  const [readTh, setReadTh] = useState<number | null>(null);
  const [voice, setVoice] = useState(false);
  // Đã tích đồng ý (e) trong popup nhưng chưa lưu; gửi kèm lần lưu kế tiếp.
  const [voiceAccepted, setVoiceAccepted] = useState(false);
  const [askVoice, setAskVoice] = useState(false);
  const [voiceTick, setVoiceTick] = useState(false);
  const [aiIntentChange, setAiIntentChange] = useState<boolean | null>(null);
  const [aiConsentChildId, setAiConsentChildId] = useState<number | null>(null);
  const [story, setStory] = useState<StorytellingSettings>(() => readStorytellingSettings(null));
  const [resetChildPrefs, setResetChildPrefs] = useState(false);
  const [loading, setLoading] = useState(true);
  const bodyRef = useRiseIn<HTMLDivElement>("section", [child?.id, loading], { delay: 70 });
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  // Tự lưu: mỗi khi cài đặt khác với lần tải/lưu gần nhất thì chờ một lúc rồi lưu, không có nút Lưu.
  const baseline = useRef<string | null>(null);
  const lastTried = useRef<string | null>(null);
  const saveRef = useRef<() => Promise<void>>(async () => {});
  const [denied, setDenied] = useState(0);
  const deny = () => { setDenied((n) => n + 1); setTimeout(() => setDenied(0), 3500); };
  const [saving, setSaving] = useState(false);
  // Lần lưu trước không tới được máy chủ: chờ lâu hơn rồi thử lưu lại cùng cài đặt đó.
  const [retryIn, setRetryIn] = useState<number | null>(null);

  const apply = useCallback((pol: SafetyPolicy | null, active: ContentCategory[], ageBand: string, lvl: number) => {
    baseline.current = null; lastTried.current = null; setRetryIn(null);
    setPolicy(pol);
    setAiIntentChange(null);
    setAiConsentChildId(null);
    setStory(readStorytellingSettings(pol));
    setResetChildPrefs(false);
    if (pol) {
      setMode(pol.requiredApprovalMode === "AutoPublishOnThreshold" ? "AutoPublishOnThreshold" : "AlwaysManual");
      const eff = effectiveStoryLength(ageBand, lvl, pol.storyLengthTarget, pol.maxStoryLength);
      setLenCustom(eff.custom);
      setLen(eff.value);
      setGate(pol.parentalGateEnabled);
      setInteractive(pol.allowInteractiveStories ?? true);
      setFeatures(readChildFeatures(pol));
      // Điều khoản đổi phiên bản thì Owner phải đồng ý lại.
      setConsent(pol.consentRecorded && !pol.consentOutdated);
      setSafetyTh(pol.safetyScoreThreshold == null ? null : Number(pol.safetyScoreThreshold));
      setReadTh(pol.readabilityScoreThreshold == null ? null : Number(pol.readabilityScoreThreshold));
      setVoice(!!pol.voiceAnswersEnabled);
      setVoiceAccepted(false);
      setRules(Object.fromEntries(pol.categories.map((x) => [x.contentCategoryId, normalizeRule(x.rule)])));
    } else {
      // Chưa có (hoặc vừa xoá) cài đặt an toàn: hiện các giá trị mặc định.
      setMode("AlwaysManual");
      setLenCustom(false);
      setLen(storyLengthFor(ageBand, lvl).target);
      setGate(true);
      setInteractive(true);
      setFeatures(readChildFeatures(null));
      setSafetyTh(null);
      setReadTh(null);
      setVoice(false);
      setVoiceAccepted(false);
      setConsent(false);
      setRules(Object.fromEntries(presetBlocked(active, ageBand).map((id) => [id, "Blocked" as const])));
    }
  }, []);

  // Chỉ tải lại khi đổi bé (theo id), không tải lại khi danh sách bé được làm mới sau khi lưu: nếu không trang sẽ nháy và cuộn về đầu.
  const childId = child?.id;
  const childAge = child?.ageBand;
  useEffect(() => {
    if (childId === undefined) return;
    let alive = true;
    setLoading(true);
    setNote(null);
    void Promise.all([
      childProfileService.getContentCategories(),
      childProfileService.getSafetyPolicy(childId),
      childProfileService.getLearningProfile(childId),
    ]).then(([c, p, lp]) => {
      if (!alive) return;
      const active = (c.data ?? []).filter((x) => x.isActive);
      const lvl = lp.success && lp.data ? lp.data.readingLevel : defaultReadingLevel(childAge ?? "");
      setCats(active);
      setLevel(lvl);
      setLearning(lp.success ? lp.data : null);
      apply(p.success ? p.data : null, active, childAge ?? "", lvl);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [childId, childAge, apply]);

  const settingsKey = JSON.stringify([mode, len, lenCustom, gate, interactive, features, safetyTh, readTh, voice, rules, consent, aiIntentChange, story, resetChildPrefs]);
  useEffect(() => {
    if (loading || !canEdit || saving) return;
    if (baseline.current === null) { baseline.current = settingsKey; return; }
    if (settingsKey === baseline.current || settingsKey === lastTried.current) return;
    // Lần đầu (hoặc điều khoản đã đổi) backend bắt buộc Owner đồng ý trước; chưa đồng ý thì chưa lưu.
    if ((!policy?.consentRecorded || policy.consentOutdated) && !consent) return;
    const id = setTimeout(() => { lastTried.current = settingsKey; void saveRef.current(); }, retryIn ?? 600);
    return () => clearTimeout(id);
  }, [settingsKey, loading, canEdit, saving, policy, consent, retryIn]);

  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const outdated = !!policy?.consentOutdated;

  const save = async () => {
    if (!child || !canEdit) return;
    // Lần lưu đầu backend bắt buộc Owner đồng ý điều khoản.
    if (!policy?.consentRecorded && !consent) {
      setNote({ ok: false, text: isOwner ? "Hãy đọc và đồng ý điều khoản ở mục Đồng ý của phụ huynh trước khi lưu." : "Người quản lý chính cần đồng ý điều khoản trước khi lưu cài đặt an toàn." });
      jump("s-consent");
      return;
    }
    setSaving(true);
    setNote(null);
    if (outdated && consent && isOwner) {
      const rc = await childProfileService.reconsent(child.id);
      if (!rc.success) { setSaving(false); setNote({ ok: false, text: rc.message }); return; }
    }
    const savePolicy = policy ? childProfileService.setSafetyPolicy : profileLifecycleService.createSafety;
    // Gửi số đã kẹp (300 … mặc định), kể cả khi bé đang lưu số cũ cao hơn: lưu tab An toàn không bị backend từ chối.
    const range = storyLengthRange(child.ageBand, level);
    const customLen = Math.min(Math.max(len, range.min), range.max);
    const res = await savePolicy(child.id, {
      ...keptPolicyFields(policy),
      // Trần tự suy ra: theo mức đọc thì phủ độ dài mặc định lớn nhất (để sau này mức đọc tăng vẫn theo mức đọc),
      // tự chỉnh thì 110% độ dài đã chọn; không bao giờ hạ trần đang lưu (backend cũng nâng như vậy).
      maxStoryLength: Math.max(policy?.maxStoryLength ?? 0, lenCustom ? storyLengthUpperBound(customLen) : LEVEL_MODE_STORY_CAP),
      storyLengthTarget: lenCustom ? customLen : null,
      requiredApprovalMode: mode,
      parentalGateEnabled: gate,
      consentRecorded: consent,
      safetyScoreThreshold: safetyTh,
      readabilityScoreThreshold: readTh,
      voiceAnswersEnabled: voice,
      voiceConsentAccepted: voice && voiceAccepted,
      ...(aiIntentChange === null ? {} : {
        aiIntentUnderstandingEnabled: voice && aiIntentChange,
        aiIntentConsentAccepted: voice && aiIntentChange,
        aiIntentConsentVersion: voice && aiIntentChange ? AI_INTENT_CONSENT_VERSION : undefined,
      }),
      allowInteractiveStories: interactive,
      ...features,
      ...storytellingRequest(story, resetChildPrefs),
      // Danh sách chặn mặc định đã được điền sẵn ở giao diện, không để backend thêm lần nữa.
      applyAgePreset: false,
      categories: rulesToRequest(cats, rules),
    });
    const failure = res.success ? null : saveFailure(res.status, res.message);
    // Nêu rõ chủ đề vừa đổi, để phụ huynh thấy ngay nếu lỡ bấm bỏ chọn.
    const savedRules = Object.fromEntries((policy?.categories ?? []).map((x) => [x.contentCategoryId, normalizeRule(x.rule)]));
    const topicNote = describeTopicChanges(cats, savedRules, rules);
    // Không tới được máy chủ: bỏ dấu "đã thử" để lần chạy sau lưu lại đúng cài đặt này.
    if (failure?.retryInMs) lastTried.current = null;
    setRetryIn(failure?.retryInMs ?? null);
    setSaving(false);
    setNote({ ok: res.success, text: failure ? failure.text : topicNote ? `Đã lưu cài đặt an toàn. ${topicNote}` : "Đã lưu cài đặt an toàn." });
    if (res.success) {
      if (res.data) apply(res.data, cats, child.ageBand, level);
      void reloadChildren();
    }
  };

  useEffect(() => { saveRef.current = save; });

  if (!child) return <p className="sub">Chưa có hồ sơ bé.</p>;

  const conflicts = favoriteConflicts(cats, rules, learning ? learningFrom(learning, child.ageBand).favorites : []);
  const removeFavorites = async (topics: string[]) => {
    if (!await confirmDialog(`Bỏ ${topics.length} chủ đề bé không đọc được khỏi “Bé thích đọc về” của ${child.nickname}?`)) return;
    setRemovingFavorites(true);
    // Lưu hồ sơ học tập là ghi đè cả hồ sơ: đọc bản mới nhất rồi mới bỏ, để không mất thay đổi ở nơi khác.
    const fresh = await childProfileService.getLearningProfile(child.id);
    const value = fresh.success && fresh.data ? learningFrom(fresh.data, child.ageBand) : null;
    const res = value
      ? await childProfileService.setLearningProfile(child.id, learningRequest({ ...value, favorites: value.favorites.filter((t) => !topics.includes(t)) }))
      : fresh;
    setRemovingFavorites(false);
    if (!res.success || !res.data) { showToast(res.message || "Chưa bỏ được chủ đề khỏi sở thích. Vui lòng thử lại.", "err"); return; }
    const saved = res.data;
    // Đã chuyển sang bé khác trong lúc lưu thì không ghi đè hồ sơ đang hiện.
    setLearning((cur) => (cur && cur.childProfileId !== saved.childProfileId ? cur : saved));
    showToast(`Đã bỏ ${topics.length} chủ đề khỏi sở thích của bé.`, "ok");
  };
  const levelLen = storyLengthFor(child.ageBand, level);
  // Phụ huynh chỉ được hạ độ dài: 300 … mặc định theo tuổi và mức đọc (backend từ chối số ngoài khoảng này).
  const lenRange = storyLengthRange(child.ageBand, level);
  const shownLen = lenCustom ? Math.min(Math.max(len, lenRange.min), lenRange.max) : levelLen.target;

  const reapplyPreset = async () => {
    setSaving(true);
    setNote(null);
    const preview = await profileLifecycleService.agePreset(child!.id);
    if (!preview.success || !preview.data) { setSaving(false); setNote({ok:false,text:preview.message}); return; }
    const names = cats.filter(c=>preview.data!.blockedCategoryIds.includes(c.id)).map(c=>c.displayName).join(', ');
    if (!await confirmDialog(`Áp dụng chặn theo tuổi ${preview.data.ageBand}: ${names || 'không có danh mục chặn'}?`)) { setSaving(false); return; }
    const res = await childProfileService.applyAgePreset(child.id);
    setSaving(false);
    setNote({ ok: res.success, text: res.success ? "Đã áp dụng danh sách chặn mặc định cho nhóm tuổi mới." : res.message });
    if (res.success && res.data) apply(res.data, cats, child.ageBand, level);
  };

  // Backend không cho xoá khi hồ sơ bé đang hoạt động vì bé đang dùng các quy tắc này.
  const activeChild = child.status === "Active";
  const removeLabel = activeChild ? `Không xoá được khi hồ sơ của ${child.nickname} đang hoạt động. Hãy tạm dừng hồ sơ trước.` : "Xoá cài đặt an toàn";
  const removePolicy = async () => {
    if (!await confirmDialog(`Xoá cài đặt an toàn của ${child.nickname}? Chế độ duyệt, các chủ đề bị chặn, giới hạn độ dài truyện, các tính năng cho bé và ghi nhận đồng ý của bạn sẽ bị xoá và không khôi phục được. Bạn cần thiết lập và đồng ý lại trước khi kích hoạt hồ sơ cho bé.`)) return;
    setSaving(true);
    setNote(null);
    const res = await profileLifecycleService.removeSafety(child.id);
    setSaving(false);
    // 404: cài đặt đã không còn nên vẫn đưa về trạng thái chưa có.
    if (!res.success && res.status !== 404) {
      showToast(res.status === 400 ? `Không xoá được vì hồ sơ của ${child.nickname} đang hoạt động. Hãy tạm dừng hồ sơ trước.`
        : res.status === 403 ? "Chỉ người quản lý chính của bé mới xoá được cài đặt an toàn."
        : "Chưa xoá được cài đặt an toàn. Vui lòng thử lại.", "err");
      return;
    }
    apply(null, cats, child.ageBand, level);
    showToast(`Đã xoá cài đặt an toàn của ${child.nickname}.`, "ok");
    void reloadChildren();
  };

  return (
    <div className="safety-tab">
      <div className="row" style={{ alignItems: "flex-start", gap: 10 }}>
        <nav className="safety-jump grow" aria-label="Các mục cài đặt an toàn">
          {NAV.map((n) => <button key={n.id} type="button" onClick={() => jump(n.id)}><n.icon className="ic" />{n.label}</button>)}
        </nav>
        {isOwner && policy && !loading && (
          <span title={removeLabel}>
            <IconButton icon={Trash2} className="btn btn-no" label={removeLabel} disabled={saving || activeChild} onClick={() => void removePolicy()} />
          </span>
        )}
      </div>

      <div ref={bodyRef} className="setbody">
        {role && !canEdit && !loading && <div className="safety-deny" onClick={deny} aria-hidden />}
        {denied > 0 && <div key={denied} className="notice err" role="status">Bạn không đủ quyền hạn để chỉnh sửa cài đặt an toàn.</div>}
        {loading ? <p className="sub">Đang tải chính sách của {child.nickname}…</p> : (
          <>
            {outdated && <div className="notice err">Điều khoản sử dụng đã thay đổi. {isOwner ? "Hãy đọc lại và đồng ý ở mục Đồng ý của phụ huynh." : "Người quản lý chính cần đồng ý lại."}</div>}
            {aiConsentNeedsRenewal(policy) && aiIntentChange === null && <AiConsentRenewal isOwner={isOwner} disabled={saving || !canEdit}
              onReview={() => setAiConsentChildId(child.id)} onDecline={() => setAiIntentChange(false)} />}
            <section id="s-mode">
              <h2 className="display">Chế độ duyệt</h2>
              <div className="sec" style={{ gap: 7 }}>
                {MODES.map((m) => (
                  <label key={m.id} className={`opt${mode === m.id ? " on" : ""}`}>
                    <input type="radio" name="mode" disabled={!canEdit} checked={mode === m.id} onChange={() => setMode(m.id)} />
                    <span title={m.s}><b>{m.b}</b></span>
                  </label>
                ))}
              </div>
              {mode === "AutoPublishOnThreshold" && (
                <div className="safety-auto">
                  {gate && <p className="notice warn">Đang bật &ldquo;Hỏi mật khẩu khi bé thoát&rdquo; nên truyện vẫn cần bạn duyệt tay. Muốn tự duyệt, hãy tắt mục đó ở phần Giới hạn và quyền.</p>}
                  <ScoreSlider label="Điểm an toàn tối thiểu" value={safetyTh} fallback={80} disabled={!canEdit} onChange={setSafetyTh} />
                  <ScoreSlider label="Độ dễ đọc tối thiểu" value={readTh} fallback={60} disabled={!canEdit} onChange={setReadTh} />
                </div>
              )}
            </section>

            <section id="s-topic">
              <h2 className="display">Chủ đề bé được đọc</h2>
              {policy && child.shouldReapplyBlockedPreset && canEdit && (
                <div className="notice ok row" style={{ justifyContent: "space-between", flexWrap: "wrap", marginBottom: 10 }}>
                  <span>Nhóm tuổi của {child.nickname} vừa đổi. Có thể áp dụng danh sách chủ đề nên chặn cho nhóm tuổi mới.</span>
                  <button className="btn btn-s" disabled={saving} onClick={() => void reapplyPreset()}>Áp dụng</button>
                </div>
              )}
              <FavoriteConflictsNotice conflicts={conflicts} disabled={removingFavorites}
                onRemove={isOwner ? (topics) => void removeFavorites(topics) : undefined}
                onAllow={canEdit ? (ids) => setRules((cur) => allowTopics(cur, ids)) : undefined} />
              <CategoryRules cats={cats} rules={rules} onChange={setRules} disabled={!canEdit} />
            </section>

            <section id="s-limit">
              <h2 className="display">Giới hạn và quyền</h2>
              <div className="field" style={{ margin: "10px 0 2px" }}>
                <span className="lbl row" style={{ justifyContent: "space-between" }}>
                  <span id="story-len-label">Độ dài truyện</span>
                  <b className="th-val-pill">khoảng {shownLen.toLocaleString("vi-VN")} từ</b>
                </span>
                <div className="seg" role="group" aria-labelledby="story-len-label">
                  <button type="button" className={!lenCustom ? "on" : ""} aria-pressed={!lenCustom} disabled={!canEdit} onClick={() => setLenCustom(false)}>Theo mức đọc</button>
                  <button type="button" className={lenCustom ? "on" : ""} aria-pressed={lenCustom} disabled={!canEdit} onClick={() => { setLen(shownLen); setLenCustom(true); }}>Tự chỉnh</button>
                </div>
                <input
                  type="range"
                  className="range th-range"
                  disabled={!canEdit || !lenCustom}
                  min={lenRange.min}
                  max={lenRange.max}
                  step={lenRange.step}
                  value={shownLen}
                  style={{ "--pct": `${((shownLen - lenRange.min) / (lenRange.max - lenRange.min)) * 100}%` } as React.CSSProperties}
                  onChange={(e) => setLen(+e.target.value)}
                  aria-label="Độ dài truyện"
                />
                <span className="th-range-bounds" aria-hidden>
                  <small>{lenRange.min.toLocaleString("vi-VN")} từ</small>
                  <small>{lenRange.max.toLocaleString("vi-VN")} từ</small>
                </span>
                <small className="sub" aria-live="polite">
                  {lenCustom
                    ? `Bạn đang tự chỉnh: AI viết khoảng ${Math.ceil(shownLen * 0.9).toLocaleString("vi-VN")}–${Math.floor(shownLen * 1.1).toLocaleString("vi-VN")} từ. Chỉ chỉnh ngắn hơn được, tối đa ${lenRange.max.toLocaleString("vi-VN")} từ theo tuổi và mức đọc của bé.`
                    : `Theo mức đọc ${level}, tự đổi khi bạn đổi mức đọc ở tab Học tập. AI viết khoảng ${levelLen.min.toLocaleString("vi-VN")}–${levelLen.max.toLocaleString("vi-VN")} từ.`}
                </small>
              </div>
              <Toggle strong on={gate} disabled={!canEdit} onChange={setGate} label="Hỏi mật khẩu khi bé thoát chế độ của bé" hint="Cổng xác nhận người lớn: bé muốn thoát ra phải nhập mật khẩu của bạn" />
            </section>

            <section id="s-feature">
              <h2 className="display">Tính năng cho bé</h2>
              <div className="safety-feature-grid">
                <Toggle on={interactive} disabled={!canEdit} onChange={setInteractive} label="Tương tác khi nghe truyện" hint="Trong lúc nghe, bé đoán tranh, điền chữ, sắp xếp sự kiện… để hiểu truyện hơn" />
                <Toggle on={voice} disabled={!canEdit} onChange={(v) => { if (v && isOwner && !policy?.voiceConsentAt && !voiceAccepted) { setVoiceTick(false); setAskVoice(true); } else setVoice(v); }}
                  label="Cho bé trả lời bằng giọng nói" hint="Giọng bé đọc to, kể lại, gửi lời được lưu để bạn nghe lại" />
                <Toggle
                  on={voice && (aiIntentChange ?? !!policy?.effectiveAiIntentUnderstandingEnabled)}
                  disabled={!isOwner || !canEdit || saving || !voice || !policy?.effectiveVoiceAnswersEnabled || !policy.voiceConsentAt}
                  onChange={(enabled) => {
                    if (enabled) setAiConsentChildId(child.id);
                    else setAiIntentChange(false);
                  }}
                  label={AI_INTENT_LABEL}
                  hint={voice ? AI_INTENT_CONSENT : "Bật và lưu quyền giọng nói trước."}
                />
                {CHILD_FEATURE_TOGGLES.map((t) => (
                  <Toggle key={t.field} on={features[t.field]} disabled={!canEdit} label={t.label}
                    hint={!features[t.field] && t.warning ? t.warning : t.hint}
                    onChange={(v) => setFeatures((f) => ({ ...f, [t.field]: v }))} />
                ))}
              </div>
            </section>

            <section id="s-story">
              <h2 className="display">Kể chuyện</h2>
              <StorytellingSettingsSection available={policy?.storytellingAvailable} value={story} voiceOn={voice} disabled={!canEdit} childSummary={childPreferenceSummary(policy)}
                resetPending={resetChildPrefs} onChange={setStory}
                onReset={() => void confirmDialog("Đặt lại lựa chọn kể chuyện của bé? Tốc độ kể và trạng thái tắt hội thoại bé đã chọn sẽ về mặc định.")
                  .then((ok) => { if (ok) setResetChildPrefs(true); })} />
            </section>

            <section id="s-consent">
              <h2 className="display">Đồng ý của phụ huynh</h2>
              {(!policy?.consentRecorded || outdated) && <p className="notice warn" style={{ marginBottom: 10 }}>Tích đồng ý bên dưới để các cài đặt được lưu tự động.</p>}
              {policy?.consentRecorded && !outdated && <span className="pill ok" style={{ marginBottom: 10, width: "fit-content" }}>{`Đã đồng ý ngày ${fmtDate(policy.consentRecordedAt)}`}</span>}
              <ConsentBlock checked={consent} onChange={setConsent} disabled={!isOwner || (!!policy?.consentRecorded && !outdated)} />
            </section>
          </>
        )}
      </div>

      {askVoice && (
        <Dialog title="Bật trả lời bằng giọng nói" onClose={() => setAskVoice(false)}>
          <div className="consent">
            <b>Trước khi bật, bạn cần biết:</b>
            <ol start={5} type="a"><li>{VOICE_CONSENT}</li></ol>
            <label className="row" style={{ alignItems: "flex-start" }}>
              <input type="checkbox" checked={voiceTick} onChange={(e) => setVoiceTick(e.target.checked)} style={{ marginTop: 3, accentColor: "var(--primary)" }} />
              <span>Tôi đã đọc và đồng ý</span>
            </label>
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn btn-g" onClick={() => setAskVoice(false)}>Huỷ</button>
            <span className="grow" />
            <button className="btn btn-p" disabled={!voiceTick} onClick={() => { setVoiceAccepted(true); setVoice(true); setAskVoice(false); }}><Mic className="ic" />Đồng ý và bật</button>
          </div>
        </Dialog>
      )}
      {aiConsentChildId === child.id && (
        <Dialog title={AI_INTENT_LABEL} onClose={() => setAiConsentChildId(null)}>
          <p>{AI_INTENT_CONSENT}</p>
          <div className="row">
            <button type="button" className="btn btn-g" onClick={() => setAiConsentChildId(null)}>Hủy</button>
            <span className="grow" />
            <button type="button" className="btn btn-p" disabled={!isOwner || !voice || !policy?.effectiveVoiceAnswersEnabled || saving}
              onClick={() => { setAiIntentChange(true); setAiConsentChildId(null); }}>Đồng ý và bật</button>
          </div>
        </Dialog>
      )}
      {canEdit && !loading && (saving || note) && (
        <div className="safety-savebar">
          {saving ? <div className="notice" role="status">Đang lưu…</div> : note && <div className={`notice ${note.ok ? "ok" : "err"}`} role="status">{note.text}</div>}
        </div>
      )}
    </div>
  );
}
