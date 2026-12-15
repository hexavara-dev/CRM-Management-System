import Link from "next/link";
import type { FinanceTransaction } from "@/hooks/use-finance-transactions";
import { SOURCE_LABEL } from "./types";

const PATH = { COST_IN: "cost-in", COST_OUT: "cost-out" } as const;

/**
 * Sumber transaksi otomatis: "Cost In · Nama Proyek" atau "Cost Out · Nama Aktivitas", bertautan ke halaman asal di proyek.
 * Transaksi manual tidak punya referensi.
 */
export function ReferenceLink({ row, onNavigate }: { row: Pick<FinanceTransaction, "reference" | "project" | "description">; onNavigate?: () => void }) {
  const reference = row.reference;
  if (!reference || reference.source === "MANUAL") return <>-</>;
  const detail = reference.source === "COST_IN" ? row.project?.name : row.description;
  const label = detail ? `${SOURCE_LABEL[reference.source]} · ${detail}` : SOURCE_LABEL[reference.source];
  if (!row.project) return <span title="Proyek sumber sudah dihapus">{label}</span>;
  return (
    <Link href={`/cost/projects/${row.project.id}/${PATH[reference.source]}`} onClick={onNavigate} className="font-medium text-primary underline underline-offset-2 hover:text-primary-hover" title={label}>
      {label}
    </Link>
  );
}
