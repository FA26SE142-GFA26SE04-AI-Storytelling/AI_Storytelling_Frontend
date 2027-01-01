/** Mã riêng cho một lần bấm: gửi lại cùng mã thì máy chủ không làm hai lần. */
export const createOperationKey = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `op-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
