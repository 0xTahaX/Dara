export const NOTE_TARGET_TYPES = [
  "transaction",
  "account",
  "goal",
  "installment",
  "debt",
  "asset",
  "portfolio_trade",
] as const;

export type NoteTargetType = (typeof NOTE_TARGET_TYPES)[number];

export type Note = {
  id: string;
  title: string;
  content: string;
  targetType: NoteTargetType | null;
  targetId: string | null;
  isPinned: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type InAppNotification = {
  id: string;
  type: "debt_due" | "installment_due";
  debtId: string | null;
  installmentId: string | null;
  dueDate: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
};
