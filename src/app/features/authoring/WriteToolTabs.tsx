'use client';
import { createContext, useContext, useState, type ReactNode } from 'react';

export type WriteTool = { id: string; label: string };

const ActiveTool = createContext<string>('');

/**
 * Cột công cụ bên phải khung viết: một thẻ, mỗi lần chỉ hiện một công cụ qua tab.
 * Các panel không được chọn chỉ ẩn (hidden), không bị huỷ, nên tác vụ AI đang chạy hay chữ đang nhập không mất khi đổi tab.
 */
export default function WriteToolTabs({ tools, initial, children }: { tools: WriteTool[]; initial?: string; children: ReactNode }) {
  const [active, setActive] = useState(initial ?? tools[0]?.id ?? '');
  return (
    <ActiveTool.Provider value={active}>
      <div className="pa-tools-tabs" role="tablist" aria-label="Công cụ hỗ trợ soạn">
        {tools.map(t => (
          <button key={t.id} type="button" role="tab" id={`pa-tool-tab-${t.id}`} aria-selected={active === t.id} aria-controls={`pa-tool-${t.id}`}
            className={`pa-tools-tab${active === t.id ? ' on' : ''}`} onClick={() => setActive(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {children}
    </ActiveTool.Provider>
  );
}

export function ToolPanel({ id, children }: { id: string; children: ReactNode }) {
  const active = useContext(ActiveTool);
  return <div role="tabpanel" id={`pa-tool-${id}`} aria-labelledby={`pa-tool-tab-${id}`} hidden={active !== id} className="pa-tools-panel">{children}</div>;
}
