"use client";

import "@/app/styles/features/landing/landing.css";
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Moon, ScanQrCode, Sun } from "lucide-react";
import Frog from "@/app/components/brand/Frog";
import PondBackdrop from "@/app/components/brand/PondBackdrop";
import { useTheme } from "@/app/context/ThemeContext";
import { circleReveal, useDrawIn, useRiseIn, useScrollRise } from "@/app/lib/motion";
import HowItWorks from "./HowItWorks";
import LandingReel from "./LandingReel";
import { BENEFITS } from "./landingContent";
import KidQrScanner from "@/app/features/kid/KidQrScanner";

export default function Landing({ onStart, onKidCode }: {
  onStart: (mode: "login" | "register") => void;
  onKidCode: (code: string) => void;
}) {
  const { theme, toggleTheme } = useTheme();
  const [scan, setScan] = useState(false);
  const heroRef = useRiseIn<HTMLElement>(".ld-rise", [], { delay: 70, distance: 12 });
  const ctaRef = useDrawIn<HTMLDivElement>(".ld-draw", [], 1300);
  const mainRef = useScrollRise<HTMLElement>(".ld-float", "ld-below");
  const flipTheme = (e: React.MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    circleReveal(r.left + r.width / 2, r.top + r.height / 2, toggleTheme);
  };

  return (
    <div className="ld">
      <PondBackdrop rich />
      <header className="ld-top">
        <a className="ld-brand" href="#top" aria-label="Taletale, về đầu trang">
          <Frog size={40} variant="face" animated={false} />
          <b className="display">Taletale</b>
        </a>
        <nav className="ld-actions" aria-label="Tài khoản và giao diện">
          <button type="button" className="ld-text-action ld-kid-scan" onClick={() => setScan(true)}>
            <ScanQrCode size={18} aria-hidden /><span>Bé vào đọc</span>
          </button>
          <button type="button" className="ld-text-action" onClick={() => onStart("login")}>Đăng nhập</button>
          <button type="button" className="ld-text-action ld-register" onClick={() => onStart("register")}>Tạo tài khoản <ArrowUpRight size={16} aria-hidden /></button>
          <button type="button" className="ld-text-action ld-theme" onClick={flipTheme}
            aria-label={theme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}>
            {theme === "dark" ? <Sun size={20} aria-hidden /> : <Moon size={20} aria-hidden />}
          </button>
        </nav>
      </header>
      {scan && <KidQrScanner onCode={(code) => { setScan(false); onKidCode(code); }} onClose={() => setScan(false)} />}
      <main ref={mainRef} id="top">
        <section ref={heroRef} className="ld-hero ld-hero-reel" aria-labelledby="ld-title">
          <span className="ld-chip ld-rise">Truyện cho bé 6–10 tuổi</span>
          <h1 id="ld-title" className="display ld-rise">Mỗi câu chuyện,<br />một khoảnh khắc <em>bên con.</em></h1>
          <p className="ld-lead ld-rise">Nền tảng kể chuyện để bố mẹ tự viết hoặc cùng AI sáng tạo câu chuyện từ đời sống. Biến một tình huống quen thuộc thành lời kể gần gũi, giúp con hiểu và biết cách ứng xử.</p>
          <LandingReel onPick={() => onStart("register")} />
          <div ref={ctaRef} className="ld-cta-row ld-rise">
            <span className="ld-cta-note" aria-hidden="true">
              <span className="display">Bố mẹ duyệt, bé mới đọc</span>
              <svg viewBox="0 0 60 40" width="60" height="40"><path className="ld-draw" d="M4 30 C 20 6, 40 6, 54 18" /><path className="ld-draw" d="M44 12 L55 19 L46 28" /></svg>
            </span>
            <button type="button" className="ld-cta" onClick={() => onStart("register")}>
              Khám phá Taletale <ArrowUpRight size={20} aria-hidden />
            </button>
          </div>
        </section>
        <section className="ld-section" aria-labelledby="ld-how-title">
          <h2 id="ld-how-title" className="display ld-float">Từ ý tưởng của bố mẹ <em>đến giờ đọc của con</em></h2>
          <HowItWorks />
        </section>
        <section className="ld-section" aria-labelledby="ld-why-title">
          <h2 id="ld-why-title" className="display ld-float">Vì sao bố mẹ chọn Taletale?</h2>
          <ul className="ld-why">
            {BENEFITS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="ld-card ld-float">
                <Icon size={40} aria-hidden />
                <h3 className="display">{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ul>
          <button type="button" className="ld-cta ld-float" onClick={() => onStart("register")}>Tạo tài khoản <ArrowUpRight size={20} aria-hidden /></button>
        </section>
      </main>
      <footer className="ld-foot">
        <div className="ld-foot-brand">
          <a className="ld-brand" href="#top"><Frog size={30} variant="face" animated={false} /><b className="display">Taletale</b></a>
        </div>
        <nav className="ld-foot-links" aria-label="Thông tin nền tảng">
          <h2 className="display">Thông tin nền tảng</h2>
          <Link className="ld-policy-link" href="/policy">Chính sách và bản quyền</Link>
        </nav>
      </footer>
    </div>
  );
}
