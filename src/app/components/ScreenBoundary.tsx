"use client";

import { Component, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  /** Màn của bé: thông báo phủ kín màn hình (không lộ khu phụ huynh phía sau) và có nút Thoát. */
  onExit?: () => void;
};

/**
 * Chặn lỗi của một màn, kể cả khi không tải được code của màn đó (tab mở từ trước lần deploy mới).
 * Không tự tải lại trang: có thể lặp vô hạn hoặc làm mất nội dung đang soạn. Đặt `key` theo màn để đổi màn là hết lỗi.
 */
export default class ScreenBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("Màn hình bị lỗi:", error);
  }

  render() {
    const { children, onExit } = this.props;
    if (!this.state.failed) return children;
    const message = <b className="display">Chưa mở được trang này. Bạn tải lại trang nhé.</b>;
    const reload = <button className="btn btn-p" onClick={() => window.location.reload()}>Tải lại trang</button>;
    if (onExit) {
      return (
        <div className="kid" role="dialog" aria-modal="true" aria-label="Chế độ của bé">
          <div className="kpane">
            <div className="kcard" role="alert" style={{ alignItems: "center", textAlign: "center" }}>
              {message}
              <div className="row">{reload}<button className="btn btn-s" onClick={onExit}>Thoát</button></div>
            </div>
          </div>
        </div>
      );
    }
    return (
      <section className="ws dock" style={{ gridTemplateColumns: "1fr" }}>
        <div className="pane"><div className="empty" role="alert">{message}{reload}</div></div>
      </section>
    );
  }
}
