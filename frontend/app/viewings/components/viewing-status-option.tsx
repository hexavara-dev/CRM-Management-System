import { CalendarDays, CheckCircle2, CircleDot, RefreshCw, XCircle } from "lucide-react";
import type { SelectOptions } from "@/components/ui/form-select";

function statusIcon(name: string) {
  const normalized = name.trim().toLocaleLowerCase("id-ID");
  if (normalized.includes("jadwal")) return CalendarDays;
  if (normalized.includes("resched") || normalized.includes("jadwal ulang")) return RefreshCw;
  if (normalized.includes("selesai") || normalized.includes("completed")) return CheckCircle2;
  if (normalized.includes("batal") || normalized.includes("cancel")) return XCircle;
  return CircleDot;
}

/** Ikon status Visit mengikuti nama master sehingga status tenant kustom tetap didukung. */
export function ViewingStatusOption({ option, selected = false }: { option: SelectOptions; selected?: boolean }) {
  const Icon = statusIcon(option.label);
  return (
    <span className={selected ? "flex min-w-0 items-center gap-2 text-[#1980C0]" : "flex min-w-0 items-center gap-2"}>
      <Icon className="size-4" />
      <span className="truncate">{option.label}</span>
    </span>
  );
}
