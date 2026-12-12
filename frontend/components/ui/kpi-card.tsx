import type { LucideIcon } from "lucide-react";

import { Card } from "@/components/ui/card";

/** Kartu ringkasan KPI berwarna yang dipakai halaman Leads dan Deals. */
export function KpiCard({
  title,
  value,
  note,
  Icon,
  className,
  iconClassName,
}: {
  title: string;
  value: string | number;
  note?: string;
  Icon: LucideIcon;
  className: string;
  iconClassName: string;
}) {
  return (
    <Card className={`min-w-0 overflow-hidden border p-2.5 ${className}`}>
      <div className="flex items-stretch gap-2">
        <span
          className={`flex w-9 shrink-0 items-center justify-center self-stretch rounded-lg ${iconClassName}`}
        >
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">{title}</p>
          <div className="mt-1 flex min-w-0 items-baseline gap-2">
            <p className="whitespace-nowrap text-lg font-bold leading-tight text-foreground tabular-nums">
              {value}
            </p>
            {note && (
              <p className="min-w-0 whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                {note}
              </p>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}
