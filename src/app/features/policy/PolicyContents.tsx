"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRiseIn } from "@/app/lib/motion";

/** Mục lục dính: tô sáng mục đang đọc khi cuộn; màn hẹp thành thanh tab ngang. */
export default function PolicyContents({ items }: { items: { id: string; title: string; icon: ReactNode }[] }) {
  const [active, setActive] = useState(items[0]?.id);
  const ref = useRiseIn<HTMLElement>("li", []);

  useEffect(() => {
    const sections = items.map(({ id }) => document.getElementById(id)).filter((el): el is HTMLElement => !!el);
    const scroller = ref.current?.closest<HTMLElement>(".policy-page");
    if (!scroller || sections.length === 0) return;
    // Mục đang đọc: mục cuối cùng có đầu đã lên quá 30% màn hình.
    // Cuộn hết trang thì các mục cuối không lên tới mốc đó: giữ mục vừa bấm (#hash) nếu còn thấy, không thì lấy mục cuối.
    const onScroll = () => {
      const atEnd = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2;
      const line = window.innerHeight * 0.3;
      const picked = sections.find((s) => `#${s.id}` === window.location.hash && s.getBoundingClientRect().top < window.innerHeight);
      setActive(atEnd ? (picked ?? sections[sections.length - 1]).id : sections.reduce((cur, s) => (s.getBoundingClientRect().top <= line ? s.id : cur), sections[0].id));
    };
    onScroll();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, [items, ref]);

  // Thanh tab ngang trên điện thoại: giữ mục đang đọc trong tầm nhìn.
  useEffect(() => {
    const list = ref.current?.querySelector("ul");
    const link = list?.querySelector<HTMLElement>(`[data-id="${active}"]`);
    if (list && link && list.scrollWidth > list.clientWidth) list.scrollTo({ left: link.offsetLeft - 16, behavior: "smooth" });
  }, [active, ref]);

  return (
    <nav ref={ref} className="policy-contents" aria-label="Mục lục chính sách">
      <h2 className="display">Nội dung</h2>
      <ul>
        {items.map(({ id, title, icon }) => (
          <li key={id}>
            <a href={`#${id}`} data-id={id} className={active === id ? "on" : undefined} aria-current={active === id ? "location" : undefined} onClick={() => setActive(id)}>
              {icon}<span>{title}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
