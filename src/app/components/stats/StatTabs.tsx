"use client";

import { useEffect, useState } from "react";
import "@/app/styles/components/stats/StatTabs.css";

/** Vị trí cuộn ngang vừa đủ để thấy trọn tab; tab đang thấy thì giữ nguyên. */
export function tabScrollLeft(
  list: { scrollLeft: number; clientWidth: number },
  tab: { offsetLeft: number; offsetWidth: number },
) {
  if (tab.offsetLeft < list.scrollLeft) return tab.offsetLeft;
  return Math.max(list.scrollLeft, tab.offsetLeft + tab.offsetWidth - list.clientWidth);
}

export default function StatTabs({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  // Chỉ cuộn thanh tab. scrollIntoView sẽ cuộn cả trang.
  useEffect(() => {
    const tab = node?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (node && tab) node.scrollLeft = tabScrollLeft(node, tab);
  }, [node, value, items.length]);

  return (
    <div role="tablist" aria-label={label} className="stat-tabs" ref={setNode}>
      {items.map((item) => {
        const on = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={on}
            className={on ? "stat-tab on" : "stat-tab"}
            onClick={() => onChange(item.id)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
