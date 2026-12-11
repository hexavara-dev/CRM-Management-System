import type { FinanceTransaction, FinanceTransactionSource, FinanceTransactionStatus, FinanceTransactionType } from "@/hooks/use-finance-transactions";

export const TYPE_LABEL: Record<FinanceTransactionType, string> = {
  INCOME: "Penerimaan",
  EXPENSE: "Pengeluaran",
  TRANSFER: "Transfer",
};

export const TYPE_CLASS: Record<FinanceTransactionType, string> = {
  INCOME: "text-success",
  EXPENSE: "text-danger",
  TRANSFER: "text-primary",
};

export const STATUS_LABEL: Record<FinanceTransactionStatus, string> = {
  PENDING: "Menunggu Konfirmasi",
  CONFIRMED: "Dikonfirmasi",
  REJECTED: "Ditolak",
};

export const STATUS_CLASS: Record<FinanceTransactionStatus, string> = {
  PENDING: "border-warning-border bg-warning-bg text-warning",
  CONFIRMED: "border-success bg-success-bg text-success",
  REJECTED: "border-danger bg-danger-bg text-danger",
};

export const SOURCE_LABEL: Record<FinanceTransactionSource, string> = {
  MANUAL: "Manual",
  COST_IN: "Cost In",
  COST_OUT: "Cost Out",
};

/** Teks referensi sumber; transaksi manual tidak punya referensi. Tautan ke Cost In/Out menyusul bersama integrasinya. */
export const referenceLabel = (row: FinanceTransaction) => (row.reference ? `${SOURCE_LABEL[row.reference.source]} #${row.reference.id.slice(0, 8)}` : "-");

/** Rekening yang ditampilkan di tabel; transfer menampilkan asal → tujuan. */
export const accountLabel = (row: FinanceTransaction) => (row.targetAccount ? `${row.account.name} → ${row.targetAccount.name}` : row.account.name);

export const formatTrxDate = (value: string) =>
  new Date(value).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
export const personLabel = (person: { name: string | null; email: string } | null) => (person ? person.email : "-");
