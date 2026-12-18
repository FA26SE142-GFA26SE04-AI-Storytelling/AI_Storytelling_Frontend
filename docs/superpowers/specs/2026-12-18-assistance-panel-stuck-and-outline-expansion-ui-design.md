# Thiết kế: panel hỗ trợ viết không kẹt "Đang lấy…" và đưa "AI viết đoạn từ dàn ý" lên màn soạn của phụ huynh

- Ngày: 2026-12-18
- Repo: `AI_Storytelling_Frontend` (chỉ sửa frontend, backend giữ nguyên)
- Trạng thái: đã duyệt, đã code (Claude, 2026-12-18)

## 1. Bối cảnh

Hai lỗi tìm thấy khi test token trên prod ngày 2026-12-18.

**Lỗi A: panel hỗ trợ viết kẹt ở "Đang lấy…".**
- Phụ huynh mở truyện #139, bấm "Tự sửa bản thảo", chọn "Nhận xét bản thảo" rồi bấm "Nhờ AI gợi ý".
- Backend làm xong: task #1004 có trạng thái `ReviewReady`.
- Panel vẫn hiện nút "Đang lấy…" có vòng quay. Phải bấm "Tải lại" mới thấy "Có nhận xét".

**Lỗi B: không có màn nào dùng được "AI viết đoạn từ dàn ý".**
- Backend đã có `ParentOutlineExpansionController`. Frontend đã có `OutlineExpansionPanel.tsx`, `OutlineBuilder.tsx`, `useOutlineExpansion.ts` và `parentOutlineExpansionService.ts`. Tất cả vào cùng commit `2578eafd` (2026-12-04).
- Nhưng chưa từng có màn nào import `OutlineExpansionPanel` hay `OutlineBuilder`. Cột công cụ ở bước "Soạn nội dung" (`ParentAuthoringWorkspace.tsx`, khoảng dòng 1126) chỉ có hai tab "Mẫu dàn ý" và "Hỗ trợ diễn đạt".
- Lúc test, tính năng chỉ gọi được bằng API (expansion #1 trên bản nháp #140 chạy đúng).
- Thiết kế gốc của backend: `AI_Storytelling_Backend/docs/superpowers/specs/2026-12-03-parent-outline-expansion-design.md`, mục 4 "Luồng sử dụng".

## 2. Nguyên nhân

### Lỗi A

Luồng hiện tại trong `app/features/story-workflow/useAssistance.ts`:

1. `requestSuggestions` gọi `create`. Khi xong, `execute` gọi `setTaskId(id)` và `polling.refresh()`.
2. Polling (`useStoryProgressPolling`, điều kiện chạy tiếp `running = t => !!t.activeOperation`) lấy task một lần. Lúc này task là `Open` và chưa có `activeOperation`, vì lệnh gợi ý chưa gửi, nên **polling dừng ngay**.
3. `requestSuggestions` gửi tiếp `POST …/{taskId}/suggestions`. Backend (`StoryAssistanceService.Generate`) **giữ kết nối HTTP cho tới khi AI chạy xong**:
   - Thời gian chờ AI là `TimeoutSeconds` (mặc định 120 giây).
   - Cộng thêm tối đa 10 giây để hoàn tất.
4. Trong lúc chờ, `busy = true` nên nút hiện "Đang lấy…". Không có gì hỏi lại trạng thái task. Panel chỉ được cập nhật khi chính lời gọi POST đó trả về.

Vì vậy, nếu phản hồi của POST không về tới trình duyệt, hoặc về rất trễ, panel đứng yên dù backend đã xong. Một số nguyên nhân có thể gây ra việc này:
- Cloudflare tunnel cắt kết nối dài.
- Tab bị treo.
- Mạng chập chờn.

Lúc test, **chưa ghi lại được** POST đã trả gì và sau bao lâu. Tuy vậy, thiết kế "chỉ biết kết quả qua một kết nối dài, polling đã tắt" là điểm yếu đã đọc thấy trong code. Cách sửa dưới đây đúng với mọi nguyên nhân mạng.

Backend đã có sẵn dữ liệu để theo dõi:
- Trước khi gọi AI, `Generate` lưu `step.Status = "Running"` và `task.ActiveOperationId`.
- Vì vậy `GET …/{taskId}` trả `activeOperation` khác null suốt lúc AI chạy, và trả null khi xong.

`useOutlineExpansion.ts` có cùng điểm yếu ở lệnh `draft`:
- Vòng hỏi lại chỉ chạy khi `expansion.isRunning`.
- Vòng đó bỏ qua mọi lượt khi `running.current` đang true, tức là đúng lúc lệnh `draft` còn treo.

### Lỗi B

Panel đã viết xong nhưng chưa được gắn vào màn nào. Backend và hook không thiếu gì.

## 3. Mục tiêu

1. Khi AI đã xong, panel hỗ trợ viết hiện kết quả trong vài giây, không cần bấm "Tải lại", **kể cả khi POST gợi ý không trả về**.
2. Trong lúc AI chạy, panel hiện khối "AI đang xử lý…" có nút Huỷ, không hiện nút "Đang lấy…" đứng yên.
3. `useOutlineExpansion` có cùng bảo đảm cho lệnh `draft`.
4. Ở bước "Soạn nội dung", phụ huynh:
   - lập dàn ý;
   - nhờ AI viết từng đoạn;
   - chèn đoạn vào bài;
   - lưu, kèm nguồn gốc `SectionDraftUsed`.

## 4. Không làm

- Không sửa backend, API hay DTO.
- Không đổi `TimeoutSeconds` / `LeaseSeconds`.
- Không chuyển lệnh gợi ý sang chạy nền 202.
- Không lưu dàn ý lên server. Dàn ý chỉ giữ trong bộ nhớ của màn soạn, theo `storyId`. Tải lại trang thì mất dàn ý, và điều này được ghi rõ trong câu hướng dẫn.
- Không hỗ trợ AI cho bản nháp giao nhiều bé mà chưa chốt một bé. Trường hợp này hiện lý do theo `aiUnavailableReason`.
- Không đụng luồng Creator (`CreatorEditor.tsx`), ngoài phần dùng chung `useAssistance` ở mục 5.1.

## 5. Phản mục tiêu (coi là hỏng dù chạy được)

- AI tự chèn chữ vào bài, hoặc tự lưu phiên bản. Phụ huynh phải bấm "Chèn vào bài" rồi bấm "Lưu".
- Bỏ qua cổng an toàn hiện có:
  - tự kiểm tra nội dung;
  - xác nhận nội dung cho bé;
  - moderation.
- Gửi lại lệnh AI hai lần, gây tốn hai lượt. Mọi lần gửi lại phải dùng đúng `operationId` cũ.
- Hỏi lại liên tục không dừng khi task không còn chạy.

## 6. Phương án đã chọn

### 6.1. Lỗi A: hỏi lại trạng thái trong lúc lệnh dài đang chạy

**Đã cân nhắc:**
1. Chỉ đổi chữ hoặc thêm nút "Tải lại". Không xử lý tận gốc.
2. Backend trả 202 ngay, rồi chạy nền. Đúng hơn nhưng phải đổi API và luồng huỷ. Ngoài phạm vi.
3. **Chọn:** frontend tự hỏi lại task trong lúc lệnh dài còn treo, và coi kết quả GET là nguồn sự thật.

**Quy tắc mới trong `useAssistance.ts`:**

1. **Điều kiện chạy tiếp của polling.** Polling chạy tiếp khi:
   - task còn `activeOperation`, **hoặc**
   - hook đang có một lệnh sinh nội dung còn treo (`suggestions`, `trials`, hoặc `clarification-answer` nếu lệnh đó gọi AI).

   Thêm một ref `inflight` (thao tác + `taskId` + `taskRevision` lúc gửi). Cho polling đọc ref này, ví dụ truyền vào `running` một hàm đọc ref.

2. **Bật lại polling khi gửi lệnh.** Ngay khi gửi một lệnh sinh nội dung, gọi `polling.refresh()` để polling chạy lại. Lượt hỏi đầu sẽ thấy `activeOperation`. Nhịp hỏi giữ như hiện tại: 1,8 giây, tối đa 180 giây.

3. **Khi GET cho thấy lệnh đã xong.** Điều kiện là `activeOperation == null` và `taskRevision` lớn hơn revision lúc gửi. Khi đó:
   - nhả `busy` và `locked`;
   - xoá `inflight`;
   - hiện kết quả từ GET;
   - không đợi POST.

   Nếu POST về sau đó, kết quả bị bỏ qua. Dùng cơ chế `scope` / so khớp `operationId` để phân biệt, và không ghi đè `message`.

4. **POST về trước GET.** Giữ hành vi cũ: cập nhật, xoá `inflight`, gọi `polling.refresh()` một lần.

5. **Mất kết nối.** Nếu POST trả `status 0` hoặc ≥ 500 mà GET chưa thấy xong, giữ quy tắc "chưa rõ" hiện có (`uncertain`, nút Thử lại gửi đúng lệnh cũ). Thêm một ngoại lệ: nếu sau đó GET thấy lệnh đã xong, tự xoá `uncertain` và `pending`.

6. **Khi AI đang chạy, hiện khối "AI đang xử lý…" có nút Huỷ** (đã có ở `AssistancePanel.tsx` dòng ~139, hiện khi `task.activeOperation`). Hiện nay khối này hiếm khi xuất hiện vì polling đã tắt. Sau khi sửa, polling thấy `activeOperation` nên khối sẽ hiện thay cho nút "Lấy gợi ý".

   Không cần đổi JSX. Chỉ đổi nhãn nút: khi `h.busy` mà task chưa có `activeOperation`, nhãn "Đang lấy…" vẫn đúng cho vài giây đầu.

**Áp dụng cùng nguyên tắc cho `useOutlineExpansion.ts`:**
- Vòng hỏi lại không còn bỏ qua lượt khi `running.current` đang true.
- Lượt hỏi đầu gửi ngay sau khi gửi `draft`.
- Khi GET thấy `!isRunning` và `status` là `Ready` hoặc `Failed`, nhả `busy` và bỏ qua phản hồi trễ của POST.
- Giữ nguyên `isUncertainFailure` và `RECORDED_AI_FAILURES`.

### 6.2. Lỗi B: thêm tab "AI viết đoạn" vào cột công cụ

**Đã cân nhắc:**
1. Đặt panel dưới ô soạn. Màn đã dài, và tách xa dàn ý.
2. **Chọn:** thêm tab thứ ba trong `WriteToolTabs` ở `ParentAuthoringWorkspace.tsx`: `{ id: "ai-outline", label: "AI viết đoạn" }`. `ToolPanel` chỉ ẩn panel chứ không huỷ, nên tác vụ đang chạy không mất khi đổi tab.

**Nội dung tab, từ trên xuống:**

1. **Câu nhắc.** Đặt trong `p.sub`: "Ghi dàn ý, chọn một phần rồi nhờ AI viết. Không ghi tên thật, địa chỉ hay trường của bé. Dàn ý chỉ giữ trong lúc trang đang mở."

2. **Nút "Lập dàn ý".** Nếu đã có ý thì nút đổi thành "Sửa dàn ý (n ý)". Bấm vào mở `OutlineBuilder`:
   - truyền `outline` là state của workspace;
   - `onSave` ghi lại state đó.

   State `outline` có kiểu `B.OutlineInput`, khởi tạo bằng `emptyOutline()` và reset khi `story.storyId` đổi. `OutlineBuilder` tạo dòng mới với `key: ''`, nhưng `normalizeOutline` (đã có) sinh lại key dạng `<nhóm>_<hậu tố>` trước khi panel gửi. Không cần sửa `outlineModel.ts`; test 11 chỉ khoá hành vi này.

3. **`OutlineExpansionPanel`**, truyền:

   | Prop | Giá trị |
   |---|---|
   | `story` | `story`, gồm `storyId`, `revisionToken` và `selectedVersionId` |
   | `outline` | state ở trên |
   | `snapshot` | `{ title: form.title, content: form.content }` |
   | `selection` | Selection gần nhất của ô nội dung. Truyền `onSelect` cho `StoryFields` trong bước soạn. Khi có `onSelect`, `StoryFields` tự hiện câu "Bôi đen một đoạn…". Câu này nói về sửa đoạn chứ không đúng với chèn đoạn, nên thêm prop `selectHint?: string` cho `StoryFields` và truyền "Đặt con trỏ ở chỗ muốn chèn đoạn AI viết". |
   | `targetChildProfileId` | `null`. Backend tự chọn bé của bản nháp, hoặc bé duy nhất đã chọn gói. |
   | `disabled` | `!canWrite \|\| !h.draft?.canUseAiAssistance \|\| h.busy` |
   | `onApply` | Xem mục 4 bên dưới. |

4. **`onApply(next, ref)`:**
   - đặt `form.title` và `form.content` theo `next`;
   - thêm `ref` vào state `assistanceRefs: B.AssistanceReference[]`. State này reset khi đổi truyện và sau mỗi lần lưu thành công.

5. **Lưu.** Chỗ gọi `h.save({ ...form, assistanceReferences: [] })` (dòng ~729) và mọi chỗ lưu khác của bước soạn dùng `assistanceReferences: assistanceRefs`. Lưu thành công thì xoá `assistanceRefs`.

6. **Khi `h.draft?.canUseAiAssistance === false`:**
   - hiện `notice warn` với `issueText(h.draft.aiUnavailableReason)`;
   - panel ở trạng thái `disabled`.

   `issueText.ts` đã có câu cho `PARENT_STORY_FINALIZED` và `ASSISTANCE_DAILY_LIMIT`. Thêm các mã còn thiếu:

   | Mã | Câu hiển thị |
   |---|---|
   | `RECIPIENT_SELECTION_REQUIRED` | "Chọn bé nhận truyện trước khi nhờ AI viết." |
   | `TARGET_CHILD_REQUIRED` | "Truyện đang giao cho nhiều bé, AI chỉ viết được khi truyện dành cho một bé." |
      | `CHILD_REFERENCE_UNAVAILABLE` | "Không đọc được hồ sơ bé. Hãy tải lại trang." |

## 7. Trường hợp biên

1. **Đổi tab khi AI đang chạy.** Panel chỉ bị ẩn, polling vẫn chạy. Quay lại tab thì thấy kết quả.
2. **Sửa bài sau khi AI viết xong.** `stale` trong panel chặn "Chèn vào bài" và gợi ý "Viết lại". Giữ nguyên.
3. **Lưu bài khi có đoạn AI chưa chèn.** Không gửi ref của đoạn đó. Chỉ ref đã chèn mới vào `assistanceRefs`.
4. **Lưu xong, `revisionToken` đổi.** Bản AI cũ thành `stale`. Giữ nguyên quy tắc `EDITOR_CONTEXT_STALE` của backend.
5. **Hết lượt viết trong ngày.** Backend trả `ASSISTANCE_DAILY_LIMIT`; `issueText` đã có câu, giữ nguyên.
6. **Rời trang khi AI đang chạy.** `useOutlineExpansion` đã tự gửi huỷ khi unmount. `useAssistance` giữ hành vi hiện tại.
7. **Polling quá 180 giây mà task vẫn chạy.** Hiện cảnh báo `timedOut` hiện có, kèm nút "Tải lại". Không hỏi lại mãi.
8. **POST trả lỗi nghiệp vụ 4xx.** Ví dụ: hết lượt, `EDITOR_CONTEXT_STALE`, `ASSISTANCE_RATE_LIMIT`. Xoá `inflight` ngay, hiện thông báo như cũ, và chỉ refresh một lần.

## 8. File cần sửa

| File | Việc |
|---|---|
| `src/app/features/story-workflow/useAssistance.ts` | Mục 6.1, quy tắc 1–5 |
| `src/app/features/story-workflow/useOutlineExpansion.ts` | Mục 6.1, phần outline |
| `src/app/features/authoring/ParentAuthoringWorkspace.tsx` | Tab "AI viết đoạn", state `outline` / `assistanceRefs`, `onSelect`, lưu kèm references |
| `src/app/features/authoring/StoryFields.tsx` | Prop `selectHint` (mặc định giữ câu cũ) |
| `src/app/features/authoring/issueText.ts` | Câu cho `RECIPIENT_SELECTION_REQUIRED`, `TARGET_CHILD_REQUIRED`, `CHILD_REFERENCE_UNAVAILABLE` |
| `src/tests/unit/story-workflow/useAssistancePolling.test.tsx` (mới) | Test cho lỗi A |
| `src/tests/unit/story-workflow/useOutlineExpansion.test.ts` | Thêm test cho lỗi A, phần outline |
| `src/tests/unit/features/authoring/parentOutlineExpansionTab.test.tsx` (mới) | Test cho lỗi B |

Không sửa `AssistancePanel.tsx` hay `OutlineExpansionPanel.tsx`, trừ khi test chứng minh cần. Nếu cần, ghi lý do vào báo cáo.

## 9. Test cần viết (viết trước, cho thấy fail rồi mới sửa)

Mock service và dùng fake timers.

### `useAssistancePolling.test.tsx`

1. **"POST gợi ý không trả về nhưng GET thấy task xong thì nhả busy và hiện kết quả"**
   - Mock `create` trả task `Open`.
   - Mock `suggestions` trả một promise không bao giờ resolve.
   - Mock `get`: lần đầu trả `activeOperation` khác null, các lần sau trả `ReviewReady`, `activeOperation: null`, `taskRevision` tăng.
   - Kỳ vọng sau vài nhịp: `busy === false`, `task.status === 'ReviewReady'`.
2. **"Đang chạy thì task có activeOperation, polling không dừng"**
   - Mock `get` trả `activeOperation` khác null ba lần liên tiếp.
   - Kỳ vọng `get` được gọi ít nhất ba lần.
3. **"POST về sau khi GET đã thấy xong thì không ghi đè message hay task"**
4. **"POST mất kết nối (status 0) rồi GET thấy xong thì tự xoá uncertain"**
5. **"Lỗi 4xx từ POST: dừng hỏi lại, giữ thông báo lỗi"**

### `useOutlineExpansion.test.ts` (thêm)

6. **"draft không trả về nhưng GET thấy Ready thì nhả busy và hiện đoạn văn"**
7. **"vòng hỏi lại vẫn chạy trong lúc lệnh draft còn treo"**

Các test hiện có của file này phải giữ nguyên kỳ vọng.

### `parentOutlineExpansionTab.test.tsx`

8. **"Bước Soạn nội dung có tab 'AI viết đoạn' hiện panel 'AI viết đoạn từ dàn ý'"**
9. **"canUseAiAssistance=false: hiện lý do bằng tiếng Việt, nút 'Viết đoạn này' bị khoá"** (dùng `RECIPIENT_SELECTION_REQUIRED`)
10. **"Chèn vào bài rồi Lưu: gửi assistanceReferences có Usage 'SectionDraftUsed'; lưu xong lần sau gửi mảng rỗng"**
11. **"Dàn ý tự nhập có dòng key rỗng: request gửi đi có key khớp ^[a-z_]+$ và không trùng"**

## 10. Lệnh kiểm chứng

Chạy trong `AI_Storytelling_Frontend/src`:

```
npx tsc --noEmit
npm run lint
npx vitest run
npm run build
```

Tất cả phải pass. Sau khi deploy, Claude kiểm lại trên prod:
- **Lỗi A:** truyện #139, chạy "Nhận xét bản thảo". Panel phải tự hiện "Có nhận xét", không bấm "Tải lại".
- **Lỗi B:** bản nháp #140, tab "AI viết đoạn". Lập dàn ý phần "Kết thúc", bấm viết, chèn, lưu. Rồi kiểm phiên bản mới có nguồn gốc `SectionDraftUsed`.

## 11. Tài liệu cần cập nhật

- Thêm vào mục 4 của `AI_Storytelling_Backend/docs/superpowers/specs/2026-12-03-parent-outline-expansion-design.md` một dòng: giao diện nằm ở tab "AI viết đoạn" của bước "Soạn nội dung" (trỏ tới spec này). Claude tự sửa.

## 12. Ràng buộc

- Nội dung cho trẻ vẫn phải qua duyệt của người. Đoạn AI viết chỉ vào bài khi phụ huynh tự chèn và lưu, rồi vẫn đi qua kiểm tra nội dung, xác nhận cho bé và moderation như cũ.
- Không commit hay push. Người dùng tự commit.

## 13. Ghi chú triển khai (2026-12-18)

- Tab đặt trong file mới `src/app/features/authoring/ParentOutlineAiTab.tsx` (dàn ý, hộp `OutlineBuilder`, thông báo không dùng được AI, `OutlineExpansionPanel`), để `ParentAuthoringWorkspace.tsx` (gần 1.600 dòng) chỉ thêm phần nối dây. File này cũng có hàm `addAssistanceRef`.
- `normalizeOutline` đã tự sinh key hợp lệ, nên `outlineModel.ts` không sửa. Test 11 khoá hành vi này.
- Test 10 kiểm `addAssistanceRef` (gom nguồn gốc, không trùng). Việc gửi `assistanceReferences` khi lưu rồi xoá sau khi lưu nằm trong `saveThenNext` của workspace, chưa có test render cả workspace; cần kiểm trên prod sau deploy.
- `useOutlineExpansion`: lượt hỏi đầu chạy theo nhịp 2,5 giây sẵn có, không hỏi ngay lập tức.
