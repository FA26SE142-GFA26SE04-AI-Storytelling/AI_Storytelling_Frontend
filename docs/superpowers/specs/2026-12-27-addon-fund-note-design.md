# Thiết kế: ghi chú tỷ lệ quỹ của gói bổ sung ở nhóm Thu nhập tác giả

- **Ngày:** 2026-12-27
- **Trạng thái:** Đã duyệt và triển khai ngày 2026-12-27 (Claude code theo cho phép riêng cho task này)
- **Đã được thay:** câu ghi chú và quy tắc tỷ lệ ở đây được thay bởi `AI_Storytelling_Backend/docs/superpowers/specs/2026-12-27-addon-fund-rate-design.md` (gói bổ sung có ô tỷ lệ riêng)
- **Phạm vi:** Chỉ Frontend, trang Cấu hình hệ thống → Thu nhập tác giả.
- **Không đụng:** Backend, API, database, Mobile, cách tính quỹ.

## 1. Lý do

Nhóm Thu nhập tác giả có hai ô tỷ lệ: "Quỹ trên Gói Đọc" và "Quỹ trên Gói Sáng tạo". Hai số này còn áp dụng cho gói bổ sung có lượt đọc thư viện, nhưng màn hình không nói. Admin nhìn vào sẽ hiểu là gói bổ sung không góp quỹ, hoặc đổi tỷ lệ Gói Đọc mà không biết gói bổ sung cũng đổi theo.

Quy tắc đang chạy ở Backend (spec `AI_Storytelling_Backend/docs/superpowers/specs/2026-12-25-plan-price-update-design.md`; code `PaymentService.CreateTransaction` và `CreatorFundCalculator`):

| Gói bổ sung của phụ huynh | Tỷ lệ góp quỹ |
|---|---|
| Có lượt đọc, không có lượt AI | Quỹ trên Gói Đọc |
| Có lượt đọc và lượt AI | Quỹ trên Gói Sáng tạo |
| Không có lượt đọc | Không góp quỹ |

Tỷ lệ được chốt lúc tạo giao dịch, nên đổi cấu hình chỉ ảnh hưởng giao dịch gói bổ sung tạo sau đó. Gói bổ sung của nhà sáng tạo không được có lượt đọc, nên không góp quỹ.

## 2. Mục tiêu / Không làm / Phản mục tiêu

**Mục tiêu**
- Admin đọc màn này biết gói bổ sung nào góp quỹ, theo ô nào, và đổi số thì ảnh hưởng giao dịch nào.

**Không làm**
- Không thêm ô tỷ lệ riêng cho gói bổ sung.
- Không đổi nhãn, giá trị, khoảng cho phép hay nội dung gửi khi lưu của 5 ô.
- Không đổi kết quả tìm kiếm cấu hình.
- Không ghi tên hay giá của gói đang bán, vì admin đổi được.

**Phản mục tiêu** (sai dù chạy được)
- Ghi chú khiến admin hiểu là mọi gói bổ sung đều góp quỹ.
- Ghi chú ghi cứng 30% hoặc 20%.
- Các ô nhập trong hàng bị lệch nhau.

## 3. Phương án đã chọn

Một ghi chú chung, đặt ngay dưới lưới 5 ô và trong cùng khung "Quỹ tác giả". Dùng đúng kiểu đang có ở nhóm Lượt đọc hợp lệ (`PlanValidReadSection.tsx`): `<div className="cp-field"><small>…</small></div>`.

Đã loại: đặt chú thích riêng dưới từng ô. Các ô trong `.ps-grid` canh theo đáy, nên thêm chữ dưới hai ô sẽ đẩy chúng lệch khỏi ba ô còn lại. Cách này còn phải sửa `PlanNumberField`, component dùng chung cho nhiều nhóm.

Nội dung, giữ nguyên từng chữ:

> Gói bổ sung có lượt đọc cũng góp quỹ: theo tỷ lệ Gói Đọc, hoặc theo tỷ lệ Gói Sáng tạo nếu gói có thêm lượt AI. Gói bổ sung không có lượt đọc thì không góp. Đổi tỷ lệ chỉ áp dụng cho giao dịch gói bổ sung tạo sau đó.

Vị trí trên màn hình:

```
┌ Quỹ tác giả ─────────────────────────────────────────────┐
│ Quỹ trên    Quỹ trên       Mức chi    Ngày     Số ngày   │
│ Gói Đọc     Gói Sáng tạo   tối thiểu  chốt kỳ  tạm giữ   │
│ [30] %      [20] %         [0] đ      [1]      [0]       │
│                                                          │
│ Gói bổ sung có lượt đọc cũng góp quỹ: theo tỷ lệ…        │
└──────────────────────────────────────────────────────────┘
```

## 4. File cần sửa

| File (tính từ `AI_Storytelling_Frontend/src`) | Thay đổi |
|---|---|
| `app/features/staff/plan-settings/PlanCreatorFundSection.tsx` | Thêm khối ghi chú ở §3 ngay sau `<div className="ps-grid">…</div>`, bên trong `cp-section`. Câu ghi chú là một chuỗi liền trong `<small>` |
| `tests/unit/staff/systemSettingsPage.test.tsx` | Thêm test ở §6 |

Không thêm CSS, component, prop hay file mới.

## 5. Trường hợp biên

| Tình huống | Kết quả mong đợi |
|---|---|
| Không có gói bổ sung nào đang bán | Ghi chú vẫn hiện, vì nó mô tả quy tắc |
| Admin sửa một trong hai tỷ lệ | Ghi chú không đổi, vì không chứa con số |
| Màn hình hẹp (≤ 640px, lưới còn một cột) | Ghi chú nằm dưới ô cuối, tự xuống dòng, không tràn ngang |
| Giao diện tối | Màu chữ theo kiểu `small` đang có, đọc được |
| Mở nhóm khác | Không thấy ghi chú này |

## 6. Test

Viết trước, chạy cho thấy fail, rồi mới sửa code. Dùng `open(OPERATE, PAY)` và `env.group` như các test có sẵn trong file.

1. Mở nhóm `author-income`: nội dung trang có đủ câu ghi chú ở §3.
2. Mở nhóm `valid-reads`: không có đoạn "Gói bổ sung có lượt đọc cũng góp quỹ".

Lệnh chạy trong `AI_Storytelling_Frontend/src`:

```powershell
npx vitest run tests/unit/staff/systemSettingsPage.test.tsx
npm test
npm run lint
npm run build
```

Test cũ phải pass mà không sửa kỳ vọng.

Kiểm bằng mắt ở nhóm Thu nhập tác giả: màn rộng, màn 375px, giao diện sáng và tối. Năm ô nhập vẫn thẳng hàng như trước.

## 7. Tài liệu và ràng buộc

- Không cần cập nhật tài liệu API, vì API không đổi.
- Nếu sau này Backend đổi quy tắc góp quỹ của gói bổ sung, phải sửa câu ghi chú trong cùng đợt.
- Không commit, push hay tạo branch khi triển khai.
