import { describe, expect, it } from "vitest";
import { readKidCode } from "@/app/features/kid/kidQrCode";
import { kidLink, qrFileName } from "@/app/features/children/qrImage";

describe("kidLink", () => {
  it("dẫn tới trang chủ (nơi nhận mã của bé) và nút quét trong app đọc lại được đúng mã", () => {
    const secret = "aB3_-".repeat(9);
    const link = kidLink(secret, "https://taletale.example");
    expect(link).toBe(`https://taletale.example/?kid=${secret}`);
    expect(readKidCode(link)).toBe(secret);
  });
});

describe("qrFileName", () => {
  it("đặt tên tệp theo tên bé, bỏ dấu tiếng Việt", () => {
    expect(qrFileName("Bé An")).toBe("ma-qr-be-an.png");
    expect(qrFileName("Đức Huy")).toBe("ma-qr-duc-huy.png");
    expect(qrFileName("  Bé   Bình!! ")).toBe("ma-qr-be-binh.png");
  });

  it("tên không còn ký tự dùng được thì lấy tên mặc định", () => {
    expect(qrFileName("🐰")).toBe("ma-qr-cua-be.png");
    expect(qrFileName("")).toBe("ma-qr-cua-be.png");
  });
});
