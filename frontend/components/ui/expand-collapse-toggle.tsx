import { ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** Kapsul "Expand semua | Collapse semua" untuk daftar bertingkat. `onChange(true)` = tutup semua. */
export function ExpandCollapseToggle({ onChange, disabled, className }: { onChange: (collapseAll: boolean) => void; disabled?: boolean; className?: string }) {
  return (
    <div className={cn("inline-flex items-center divide-x divide-neutral-border overflow-hidden rounded-full border border-neutral-border bg-white shadow-xs", className)}>
      {([[false, ChevronsUpDown, "Expand semua"], [true, ChevronsDownUp, "Collapse semua"]] as const).map(([all, Icon, label]) => (
        <button
          key={label}
          type="button"
          disabled={disabled}
          onClick={() => onChange(all)}
          className="flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-medium whitespace-nowrap text-ink-secondary transition-colors hover:bg-primary-surface hover:text-primary disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-ink-secondary"
        >
          <Icon className="size-3.5" /> {label}
        </button>
      ))}
    </div>
  );
}
