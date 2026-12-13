"use client";

import type { ReactNode } from "react";
import { CalendarDays, Paperclip, Phone, UserRound } from "lucide-react";
import { LabelBadge } from "@/app/crm-configuration/leads-label/label-icons";
import { KanbanColumn } from "@/components/ui/kanban-board";
import { ScrollContainer } from "@/components/ui/scroll-container";
import type { PipelineStage } from "@/hooks/use-pipeline-stages";
import { resolvePipelineColor } from "@/lib/pipeline-color";

export const PREVIEW_FALLBACK = "#98A2B3";

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";

/** Kartu contoh dengan tampilan yang sama seperti kartu Pipeline Leads/Deals. */
export function PreviewCard({
  accent,
  name,
  phone,
  product,
  detail,
  labels = [],
  amount,
  sales,
  age,
  ageKind,
}: {
  accent: string;
  name: string;
  phone: string;
  product: string;
  detail: string;
  labels?: { name: string; color: string; icon?: string }[];
  amount?: string;
  sales: string;
  age: string;
  ageKind: "contact" | "update";
}) {
  const AgeIcon = ageKind === "contact" ? Phone : CalendarDays;
  return (
    <article className="group relative overflow-hidden rounded-xl border border-[#EAECF0] bg-white p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.05)] transition-[box-shadow,border-color,translate] duration-200 ease-out hover:-translate-y-0.5 hover:border-transparent hover:shadow-[0_10px_24px_-10px_rgba(16,24,40,0.25)]">
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 origin-top scale-y-0 transition-transform duration-300 ease-out group-hover:scale-y-100" style={{ backgroundColor: accent }} />
      <div className="flex items-center gap-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-transform duration-200 group-hover:scale-105" style={{ backgroundColor: `${accent}22`, color: accent }}>
          {initials(name)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-[#101828] transition-colors group-hover:text-[#0B63F6]">{name}</p>
          <p className="truncate text-[11px] text-[#667085]">{phone}</p>
        </div>
      </div>
      <div className="mt-3 space-y-1.5">
        <span className="block max-w-full truncate rounded-md bg-[#EEF4FF] px-2 py-1 text-[11px] font-medium text-[#0B63F6]">{product}</span>
        <p className="break-words text-[11px] leading-4 text-[#475467]">{detail}</p>
      </div>
      {labels.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {labels.map((label) => (
            <LabelBadge key={label.name} name={label.name} color={label.color} icon={label.icon} className="gap-1 px-2 py-0.5 text-[11px] [&_svg]:size-3" />
          ))}
        </div>
      )}
      {amount && <p className="mt-2.5 text-base leading-6 font-bold tracking-tight text-[#101828]">{amount}</p>}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-dashed border-[#EAECF0] pt-2.5 text-[11px] text-[#475467]">
        <span className="flex min-w-0 items-center gap-1.5">
          <UserRound className="size-3.5 shrink-0 text-[#98A2B3]" />
          <span className="truncate font-medium text-[#344054]">{sales}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-[#F2F4F7] px-2 py-0.5 font-medium text-[#344054]">
          <AgeIcon className="size-3" />
          {age}
        </span>
      </div>
    </article>
  );
}

/** Papan pratinjau: kolom tahapan aktif memakai KanbanColumn yang sama dengan Pipeline. */
export function PreviewBoard({
  stages,
  noun,
  subtitle,
  renderCards,
}: {
  stages: PipelineStage[];
  noun: string;
  subtitle?: (stage: PipelineStage, shown: number) => string;
  renderCards: (stage: PipelineStage, accent: string, shown: number) => ReactNode;
}) {
  if (stages.length === 0) return <p className="py-10 text-center text-sm text-[#6b6b6b]">Belum ada tahapan aktif.</p>;
  return (
    <ScrollContainer className="max-h-[70vh] w-full overflow-x-auto pb-4">
      <div className="flex w-max items-start gap-4">
        {stages.map((stage) => {
          const accent = resolvePipelineColor(stage.color, PREVIEW_FALLBACK);
          const shown = Math.min(3, stage.itemCount);
          const more = stage.itemCount - shown;
          return (
            <KanbanColumn key={stage.id} title={stage.name} count={stage.itemCount} subtitle={subtitle?.(stage, shown)} color={stage.color}>
              {shown > 0 ? (
                renderCards(stage, accent, shown)
              ) : (
                <p className="grid min-h-[162px] place-items-center rounded-xl border border-dashed border-[#D0D5DD] bg-white/60 px-2 text-center text-xs text-[#98A2B3]">
                  Belum ada {noun}
                </p>
              )}
              {more > 0 && <p className="px-1 text-xs font-medium text-[#475467]">+ {more} {noun.toLowerCase()} lainnya</p>}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[11px] text-[#667085]">
                <span>Probabilitas {stage.probability}%</span>
                {stage.evidences.length > 0 && (
                  <span className="flex items-center gap-1">
                    <Paperclip className="size-3" />
                    {stage.evidences.length} evidence
                  </span>
                )}
              </div>
            </KanbanColumn>
          );
        })}
      </div>
    </ScrollContainer>
  );
}
