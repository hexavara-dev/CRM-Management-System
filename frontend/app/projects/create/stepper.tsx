"use client";

import { cn } from "@/lib/utils";

export const STEPS = ["Information", "Unit Type", "Loc Hierarchy", "Preview"];

export function Stepper({
  current,
  onStepChange,
  clickable = false,
  steps = STEPS,
  className,
}: {
  current: number;
  onStepChange?: (step: number) => void;
  clickable?: boolean;
  /** Label langkah; bawaan untuk wizard project perumahan. */
  steps?: readonly string[];
  className?: string;
}) {
  return (
    <ol className={cn("flex items-center gap-2 text-[11px]", className)}>
      {steps.map((s, i) => (
        <li key={s} className="flex items-center gap-2">
          <button
            type="button"
            disabled={!clickable}
            onClick={() => onStepChange?.(i)}
            className={cn(
              "grid size-5 place-items-center rounded-full border text-[10px] font-semibold",
              clickable && "cursor-pointer hover:ring-2 hover:ring-primary/20",
              !clickable && "cursor-default",
              i === current ? "border-primary bg-primary text-white" : i < current ? "border-primary text-primary" : "border-[#D9D9DE] text-ink-subtle",
            )}
          >
            {i + 1}
          </button>
          <button type="button" disabled={!clickable} onClick={() => onStepChange?.(i)} className={cn(i === current ? "font-medium text-ink" : "text-ink-subtle", clickable && "cursor-pointer")}>{s}</button>
          {i < steps.length - 1 && <span className="mx-1 h-px w-6 bg-[#D9D9DE]" />}
        </li>
      ))}
    </ol>
  );
}
