/** Cắt danh sách theo trang; `page` ngoài khoảng thì lấy trang gần nhất còn tồn tại. */
export function paginate<T>(items: readonly T[], page: number, pageSize: number) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(Math.max(1, page), totalPages);
  const offset = (current - 1) * pageSize;
  return { items: items.slice(offset, offset + pageSize), page: current, totalPages, offset };
}
