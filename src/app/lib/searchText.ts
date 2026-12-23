/** Bỏ dấu và chữ hoa để tìm được cả khi gõ không dấu ("dan kien" khớp "Đàn Kiến"). */
export const foldSearchText = (text: string) =>
  text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
