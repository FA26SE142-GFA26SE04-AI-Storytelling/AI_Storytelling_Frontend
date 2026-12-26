import { restoreUntilNote } from "@/app/features/staff/creatorTrash";
import { confirmDialog } from "@/app/lib/confirm";
import { showToast } from "@/app/lib/toast";
import { needsChildConfirm, storyTrashService, type TrashRole } from "@/app/services/storyTrashService";

const name = (title: string) => title.trim() || "chưa đặt tên";

/**
 * Chuyển truyện vào thùng rác sau khi người dùng xác nhận. Phụ huynh: nếu bé đã đọc truyện thì backend trả 409
 * `STORY_USED_BY_CHILD`, hỏi thêm một lần rồi gọi lại với `confirm=true`. Trả true khi truyện đã vào thùng rác.
 */
export async function moveStoryToTrash(role: TrashRole, storyId: number, title: string): Promise<boolean> {
  if (!(await confirmDialog(`Chuyển truyện "${name(title)}" vào thùng rác? Bạn có thể khôi phục trước khi hết hạn lưu.`))) return false;
  let r = await storyTrashService.move(role, storyId);
  if (needsChildConfirm(r)) {
    if (!(await confirmDialog(`Bé đã đọc hoặc được chọn truyện "${name(title)}". Vẫn chuyển vào thùng rác? Bé sẽ không thấy truyện này nữa cho đến khi bạn khôi phục.`))) return false;
    r = await storyTrashService.move(role, storyId, true);
  }
  if (!r.success) { showToast(r.message || "Không chuyển được truyện vào thùng rác.", "err"); return false; }
  showToast(`Đã chuyển truyện vào thùng rác.${restoreUntilNote(r.data?.restoreDeadlineAt)}`);
  return true;
}

/** Xóa ngay một truyện đang trong thùng rác (không khôi phục được). Trả true khi đã xóa. */
export async function purgeStory(role: TrashRole, storyId: number, title: string): Promise<boolean> {
  if (!(await confirmDialog(`Xóa ngay "${name(title)}"? Truyện sẽ biến mất khỏi thùng rác và bạn không khôi phục được.`))) return false;
  let r = await storyTrashService.purge(role, storyId);
  if (needsChildConfirm(r)) {
    if (!(await confirmDialog(`Bé đã đọc hoặc được chọn truyện "${name(title)}". Vẫn xóa ngay? Truyện sẽ biến mất vĩnh viễn, lịch sử đọc của bé vẫn được giữ.`))) return false;
    r = await storyTrashService.purge(role, storyId, true);
  }
  if (!r.success) { showToast(r.message || "Không xóa được truyện.", "err"); return false; }
  showToast("Đã xóa truyện.");
  return true;
}

/**
 * Xóa ngay toàn bộ truyện trong thùng rác (không khôi phục được) sau một lần xác nhận. Phụ huynh: các truyện bé đã đọc
 * bị backend trả 409 `STORY_USED_BY_CHILD` được gom lại, hỏi thêm một lần rồi xóa với `confirm=true`.
 * Trả true khi có ít nhất một truyện đã bị xóa (để màn hình tải lại danh sách).
 */
export async function purgeAllStories(role: TrashRole, stories: { storyId: number }[]): Promise<boolean> {
  if (stories.length === 0) return false;
  if (!(await confirmDialog(`Xóa ngay tất cả ${stories.length} truyện trong thùng rác? Truyện sẽ biến mất vĩnh viễn và bạn không khôi phục được.`))) return false;

  let deleted = 0;
  let failed = 0;
  const usedByChild: number[] = [];
  for (const s of stories) {
    const r = await storyTrashService.purge(role, s.storyId);
    if (r.success) deleted++;
    else if (needsChildConfirm(r)) usedByChild.push(s.storyId);
    else failed++;
  }

  if (usedByChild.length > 0
    && await confirmDialog(`Bé đã đọc hoặc được chọn ${usedByChild.length} truyện. Vẫn xóa ngay? Truyện sẽ biến mất vĩnh viễn, lịch sử đọc của bé vẫn được giữ.`)) {
    for (const storyId of usedByChild) {
      const r = await storyTrashService.purge(role, storyId, true);
      if (r.success) deleted++; else failed++;
    }
  }

  if (failed > 0) showToast(`Đã xóa ${deleted} truyện, ${failed} truyện chưa xóa được.`, "err");
  else if (deleted > 0) showToast(`Đã xóa ${deleted} truyện.`);
  return deleted > 0;
}

/** Khôi phục truyện từ thùng rác về lại danh sách. Trả true khi thành công. */
export async function restoreStory(role: TrashRole, storyId: number): Promise<boolean> {
  const r = await storyTrashService.restore(role, storyId);
  if (!r.success) { showToast(r.message || "Không khôi phục được truyện.", "err"); return false; }
  showToast("Đã khôi phục truyện.");
  return true;
}
