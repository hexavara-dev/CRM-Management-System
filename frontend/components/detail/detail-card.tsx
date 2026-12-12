"use client";

import { BadgeInfo, Check, Circle } from "lucide-react";
import type { ComponentType, ReactNode } from "react";

import { cn } from "@/lib/utils";

type IconType = ComponentType<{ className?: string }>;

/** Kartu bagian halaman detail (Lead/Deal): ikon judul dalam kotak, garis pemisah, lalu isi. */
export function SectionCard({
  title,
  icon: Icon,
  action,
  children,
  className,
}: {
  title: string;
  icon: IconType;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-sm", className)}>
      <div className="mb-4 flex items-center justify-between gap-3 border-b border-[#EAECF0] pb-4">
        <h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[#101828]">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#EFF8FF]">
            <Icon className="size-4 text-[#1570EF]" />
          </span>
          <span className="truncate">{title}</span>
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Baris label–nilai berikon kecil; nilai kosong tampil "—". */
export function InfoRow({
  label,
  icon: Icon,
  children,
  labelWidth = 120,
}: {
  label: string;
  icon?: IconType;
  children?: ReactNode;
  labelWidth?: number;
}) {
  return (
    <div className="grid items-start gap-2 py-1.5 text-sm" style={{ gridTemplateColumns: `${labelWidth}px minmax(0,1fr)` }}>
      <span className="flex items-start gap-2 pt-px text-xs leading-5 text-[#667085]">
        {Icon && <Icon className="mt-0.5 size-3.5 shrink-0" />}
        {label}
      </span>
      <div className="min-w-0 break-words font-medium text-[#101828]">{children || "—"}</div>
    </div>
  );
}

/** Badge lembut untuk nilai di InfoRow (project, status, metode bayar, dll). */
export function SoftBadge({ children, tone = "blue", className }: { children: ReactNode; tone?: "blue" | "green" | "amber" | "red" | "gray"; className?: string }) {
  const tones = {
    blue: "bg-[#EFF8FF] text-[#175CD3]",
    green: "bg-[#DCFCE7] text-[#15803D]",
    amber: "bg-[#FEF0C7] text-[#B54708]",
    red: "bg-[#FEE4E2] text-[#B42318]",
    gray: "bg-[#F2F4F7] text-[#344054]",
  };
  return (
    <span className={cn("inline-flex max-w-full break-words rounded-md px-2 py-0.5 text-xs leading-tight", tones[tone], className)}>
      {children}
    </span>
  );
}

/** Progress fase pipeline: fase terlewati bercentang hijau, fase aktif bercincin biru. */
export function StageProgress({
  stages,
  currentIndex,
  dateOf,
  info,
  emptyText = "Pipeline belum dikonfigurasi.",
}: {
  stages: { id: string; name: string }[];
  currentIndex: number;
  /** Tanggal masuk fase; kosong untuk fase yang belum dicapai. */
  dateOf: (stage: { id: string; name: string }, index: number) => string | undefined;
  info?: { title: string; detail?: string };
  emptyText?: string;
}) {
  if (stages.length === 0) {
    return <p className="py-8 text-center text-sm text-[#667085]">{emptyText}</p>;
  }
  return (
    <>
      <div className="flex px-1 pt-1 pb-1">
        {stages.map((stage, index) => {
          const completed = currentIndex >= 0 && index < currentIndex;
          const current = index === currentIndex;
          return (
            <div key={stage.id} className="relative min-w-0 flex-1 text-center">
              {index > 0 && (
                <div className={cn("absolute right-1/2 top-2.5 h-0.5 w-full", completed || current ? "bg-[#32D583]" : "bg-[#D0D5DD]")} />
              )}
              <div className="relative z-10 mx-auto flex size-5 items-center justify-center rounded-full bg-white">
                {completed ? (
                  <span className="flex size-5 items-center justify-center rounded-full bg-[#32D583] text-white">
                    <Check className="size-3" />
                  </span>
                ) : current ? (
                  <span className="size-5 rounded-full border-[5px] border-[#1570EF] bg-white" />
                ) : (
                  <Circle className="size-5 text-[#D0D5DD]" />
                )}
              </div>
              <p className={cn("mt-2 break-words px-0.5 text-xs font-semibold leading-4", current && "text-[#1570EF]")} title={stage.name}>
                {stage.name}
              </p>
              <p className="mt-1 text-[11px] text-[#667085]">{index <= currentIndex ? dateOf(stage, index) ?? "—" : "—"}</p>
            </div>
          );
        })}
      </div>
      {info && (
        <div className="mt-4 rounded-lg bg-[#EFF8FF] p-3 text-[13px] text-[#344054]">
          <p className="flex items-center gap-2 font-semibold text-[#175CD3]">
            <BadgeInfo className="size-4 shrink-0" /> {info.title}
          </p>
          {info.detail && <p className="mt-1 pl-6">{info.detail}</p>}
        </div>
      )}
    </>
  );
}
