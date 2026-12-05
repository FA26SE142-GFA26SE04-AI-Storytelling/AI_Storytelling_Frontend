"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

export type SelectOption<T extends string> = { value: T; label: string };

const fold = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase().trim();

type PortalPos = { top?: number; bottom?: number; left: number; width: number; maxHeight: number };

function measurePortalPos(btn: HTMLButtonElement | null): PortalPos | null {
  if (!btn || typeof window === "undefined") return null;
  const r = btn.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const spaceBelow = vh - r.bottom - 12;
  const spaceAbove = r.top - 12;
  const openAbove = spaceBelow < 180 && spaceAbove > spaceBelow;
  const maxHeight = Math.max(120, Math.min(280, openAbove ? spaceAbove : spaceBelow));
  const width = Math.min(r.width, vw - 16);
  const left = Math.max(8, Math.min(r.left, vw - width - 8));
  return openAbove
    ? { left, width, maxHeight, bottom: vh - r.top + 6 }
    : { left, width, maxHeight, top: r.bottom + 6 };
}

/** Ô chọn có danh sách thả xuống theo giao diện của app, thay cho <select> gốc của trình duyệt. */
export default function Select<T extends string>({ value, options, onChange, placeholder, ariaLabel, className, portal, disabled, searchable, searchPlaceholder, multiple, values, onChangeValues, maxSelected }: {
  value?: T;
  options: SelectOption<T>[];
  onChange?: (v: T) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  portal?: boolean;
  disabled?: boolean;
  /** Hiện ô gõ để lọc danh sách (không phân biệt hoa thường, bỏ dấu tiếng Việt). */
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Chọn nhiều: dùng values/onChangeValues thay cho value/onChange; danh sách giữ mở sau mỗi lần chọn. */
  multiple?: boolean;
  values?: T[];
  onChangeValues?: (v: T[]) => void;
  /** Số lựa chọn tối đa khi chọn nhiều. */
  maxSelected?: number;
}) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const [pos, setPos] = useState<PortalPos | null>(null);
  const [q, setQ] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const picked = multiple ? (values ?? []) : value !== undefined ? [value] : [];
  const isOn = (v: T) => picked.includes(v);
  const full = !!multiple && maxSelected !== undefined && picked.length >= maxSelected;
  const cur = multiple
    ? picked.length ? { label: options.filter((o) => isOn(o.value)).map((o) => o.label).join(", ") } : undefined
    : options.find((o) => o.value === value);
  const needle = searchable ? fold(q) : "";
  const shown = needle ? options.filter((o) => fold(o.label).includes(needle)) : options;

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!root.current?.contains(target) && !listRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("mousedown", down);
    return () => document.removeEventListener("mousedown", down);
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !portal || typeof window === "undefined") { setPos(null); return; }
    const place = () => setPos(measurePortalPos(btnRef.current));
    place();
    const onScroll = (e: Event) => {
      if (listRef.current && e.target instanceof Node && listRef.current.contains(e.target)) return;
      place();
    };
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, portal, options.length]);

  useEffect(() => {
    if (!open || hi < 0) return;
    const item = listRef.current?.children[hi] as HTMLElement | undefined;
    item?.scrollIntoView?.({ block: "nearest" });
  }, [open, hi]);

  useEffect(() => {
    if (open && searchable) searchRef.current?.focus();
  }, [open, searchable, pos]);

  const openList = () => {
    if (disabled || options.length === 0) return;
    if (portal) setPos(measurePortalPos(btnRef.current));
    setQ("");
    setHi(Math.max(0, options.findIndex((o) => isOn(o.value))));
    setOpen(true);
  };
  const pick = (v: T) => {
    if (multiple) {
      if (!isOn(v) && full) return;
      onChangeValues?.(isOn(v) ? picked.filter((x) => x !== v) : [...picked, v]);
      return;
    }
    onChange?.(v); setOpen(false); setQ(""); btnRef.current?.focus();
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (disabled || options.length === 0) return;
    if (searchable && open && e.key === " ") return;
    if (e.key === "Escape") {
      if (open) { e.stopPropagation(); setOpen(false); btnRef.current?.focus(); }
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) { openList(); return; }
      if (shown.length) setHi((i) => (Math.max(i, 0) + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length);
    } else if (e.key === "Home" && open && !searchable) {
      e.preventDefault(); setHi(0);
    } else if (e.key === "End" && open && !searchable) {
      e.preventDefault(); setHi(shown.length - 1);
    } else if ((e.key === "Enter" || e.key === " ") && open && hi >= 0 && shown[hi]) {
      e.preventDefault();
      pick(shown[hi].value);
    }
  };

  const listNode = open ? (
    <ul
      ref={listRef}
      className={`sel-list${portal ? " sel-portal" : ""}`}
      role="listbox"
      aria-label={ariaLabel}
      aria-multiselectable={multiple || undefined}
      style={portal && pos ? pos : undefined}
    >
      {searchable && (
        <li className="sel-search" role="presentation">
          <input
            ref={searchRef}
            className="inp"
            type="text"
            value={q}
            placeholder={searchPlaceholder ?? "Tìm…"}
            aria-label={searchPlaceholder ?? "Tìm trong danh sách"}
            onChange={(e) => { setQ(e.target.value); setHi(0); }}
          />
        </li>
      )}
      {searchable && shown.length === 0 && <li className="sel-empty" role="presentation">Không tìm thấy kết quả.</li>}
      {shown.map((o, i) => (
        <li
          key={o.value}
          role="option"
          aria-selected={isOn(o.value)}
          aria-disabled={multiple && full && !isOn(o.value) ? true : undefined}
          className={`sel-opt${i === hi ? " hi" : ""}${isOn(o.value) ? " on" : ""}${multiple && full && !isOn(o.value) ? " off" : ""}`}
          onMouseMove={() => { if (hi !== i) setHi(i); }}
          onMouseDown={(e) => { e.preventDefault(); pick(o.value); }}
        >
          <span>{o.label}</span>{isOn(o.value) && <Check className="ic" />}
        </li>
      ))}
    </ul>
  ) : null;

  return (
    <div className={`sel${className ? ` ${className}` : ""}`} ref={root} onKeyDown={onKey}>
      <button
        ref={btnRef}
        type="button"
        disabled={disabled}
        className={`inp sel-btn${open ? " open" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => (open ? setOpen(false) : openList())}
      >
        <span className={cur ? "" : "sel-ph"}>{cur?.label ?? placeholder ?? ""}</span>
        <ChevronDown className="ic sel-chev" />
      </button>
      {portal && typeof document !== "undefined" ? (listNode ? createPortal(listNode, document.body) : null) : listNode}
    </div>
  );
}
