"use client";

import * as React from "react";

import { ScrollContainer } from "@/components/ui/scroll-container";
import { pipelineTextColor, resolvePipelineColor } from "@/lib/pipeline-color";
import { cn } from "@/lib/utils";

export type KanbanMinimapColumn = { id: string; color?: string | null };

/** Lebar kolom board; dipakai juga oleh minimap untuk menggambar proporsi kolom. */
export const KANBAN_COLUMN_WIDTH = 300;

/**
 * Board kanban yang bisa digeser horizontal dengan kolom berukuran tetap,
 * plus minimap di pojok kanan bawah yang menunjukkan bagian board yang terlihat.
 */
export function KanbanBoard({
  columns,
  className,
  bottomGap = 24,
  children,
}: {
  columns: KanbanMinimapColumn[];
  className?: string;
  /** Jarak dasar board ke dasar layar; board mengisi sisa tinggi layar agar scrollbar & minimap selalu terlihat. */
  bottomGap?: number;
  children: React.ReactNode;
}) {
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const [view, setView] = React.useState({ left: 0, width: 1, overflow: false });
  const rootRef = React.useRef<HTMLDivElement>(null);
  const rowRef = React.useRef<HTMLDivElement>(null);
  const [fillHeight, setFillHeight] = React.useState<number>();

  // Kolom kosong mengikuti tinggi kolom terisi yang paling tinggi agar dasar kolom sejajar.
  React.useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const measure = () => {
      const filled = Array.from(row.children).filter((child) => (child as HTMLElement).dataset.empty !== "true") as HTMLElement[];
      const tallest = Math.max(0, ...filled.map((child) => child.offsetHeight));
      setFillHeight(tallest || undefined);
    };
    measure();
    const observer = new ResizeObserver(measure);
    Array.from(row.children).forEach((child) => observer.observe(child));
    const mutations = new MutationObserver(() => {
      observer.disconnect();
      Array.from(row.children).forEach((child) => observer.observe(child));
      measure();
    });
    mutations.observe(row, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-empty"] });
    return () => {
      observer.disconnect();
      mutations.disconnect();
    };
  }, []);
  const [height, setHeight] = React.useState<number>();

  // Tinggi board = sisa tinggi layar di bawah posisi board, minimal 384px.
  React.useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = () => setHeight(Math.max(384, window.innerHeight - root.getBoundingClientRect().top - bottomGap));
    measure();
    window.addEventListener("resize", measure);
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    return () => {
      window.removeEventListener("resize", measure);
      observer.disconnect();
    };
  }, [bottomGap]);

  React.useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const update = () => {
      const { scrollLeft, scrollWidth, clientWidth } = element;
      setView({
        left: scrollWidth ? scrollLeft / scrollWidth : 0,
        width: scrollWidth ? Math.min(1, clientWidth / scrollWidth) : 1,
        overflow: scrollWidth > clientWidth + 1,
      });
    };
    update();
    element.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(element);
    if (element.firstElementChild) observer.observe(element.firstElementChild);
    return () => {
      element.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [columns.length]);

  // Klik-tahan di area kosong board lalu geser untuk menggeser board ke kiri/kanan.
  const pan = React.useRef<{ x: number; left: number } | null>(null);
  const [panning, setPanning] = React.useState(false);
  const startPan = (event: React.PointerEvent<HTMLDivElement>) => {
    const element = scrollRef.current;
    if (!element || event.button !== 0 || event.pointerType === "touch") return;
    const target = event.target as HTMLElement;
    // Kartu, tombol, dan input tetap memakai interaksinya sendiri (drag & drop, klik).
    if (target.closest("article, button, a, input, textarea, select, [role='button']")) return;
    // Area scrollbar bawaan dibiarkan agar scrollbar tetap bisa diseret.
    if (event.clientY > element.getBoundingClientRect().bottom - 12) return;
    pan.current = { x: event.clientX, left: element.scrollLeft };
    setPanning(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const movePan = (event: React.PointerEvent<HTMLDivElement>) => {
    const element = scrollRef.current;
    if (!element || !pan.current) return;
    element.scrollLeft = pan.current.left - (event.clientX - pan.current.x);
  };
  const endPan = () => {
    pan.current = null;
    setPanning(false);
  };

  return (
    <div ref={rootRef} className="relative min-h-0">
      {/* Board hanya scroll ke samping; tiap kolom scroll ke bawah sendiri dan tingginya mengikuti isi. */}
      <ScrollContainer
        ref={scrollRef}
        style={{ height }}
        className={cn("w-full overflow-x-auto overflow-y-hidden pb-6 [&::-webkit-scrollbar]:h-2.5",  view.overflow && (panning ? "cursor-grabbing select-none" : "cursor-grab"), className)}
        onPointerDown={view.overflow ? startPan : undefined}
        onPointerMove={movePan}
        onPointerUp={endPan}
        onPointerCancel={endPan}
      >
        <div ref={rowRef} className="flex h-full w-max items-start gap-4" style={{ ["--kanban-fill" as string]: fillHeight ? `${fillHeight}px` : undefined }}>{children}</div>
      </ScrollContainer>
      {view.overflow && columns.length > 1 && (
        <KanbanMinimap columns={columns} view={view} scrollRef={scrollRef} />
      )}
    </div>
  );
}

function KanbanMinimap({
  columns,
  view,
  scrollRef,
}: {
  columns: KanbanMinimapColumn[];
  view: { left: number; width: number };
  scrollRef: React.RefObject<HTMLDivElement | null>;
}) {
  const trackRef = React.useRef<HTMLDivElement>(null);
  const dragging = React.useRef(false);

  /** Memusatkan area terlihat pada posisi pointer di minimap. */
  const scrollTo = (clientX: number) => {
    const track = trackRef.current;
    const element = scrollRef.current;
    if (!track || !element) return;
    const rect = track.getBoundingClientRect();
    const ratio = (clientX - rect.left) / rect.width;
    element.scrollLeft = ratio * element.scrollWidth - element.clientWidth / 2;
  };

  return (
    <div
      ref={trackRef}
      aria-hidden="true"
      title="Klik atau seret untuk berpindah bagian board"
      className="absolute right-4 bottom-6 z-20 flex h-12 cursor-pointer touch-none gap-1 rounded-lg border border-[#E4E7EC] bg-white/90 p-1.5 shadow-lg backdrop-blur select-none"
      style={{ width: Math.min(240, 18 * columns.length + 12) }}
      onPointerDown={(event) => {
        dragging.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        scrollTo(event.clientX);
      }}
      onPointerMove={(event) => dragging.current && scrollTo(event.clientX)}
      onPointerUp={() => {
        dragging.current = false;
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
    >
      {columns.map((column) => (
        <span
          key={column.id}
          className="flex-1 rounded-sm"
          style={{ backgroundColor: `${resolvePipelineColor(column.color, "#98A2B3")}40` }}
        />
      ))}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-1 rounded-md border-2 border-[#1769FF] bg-[#1769FF]/10 transition-[left] duration-75"
        style={{ left: `calc(${view.left * 100}% + 2px)`, width: `calc(${view.width * 100}% - 4px)` }}
      />
    </div>
  );
}

/**
 * Kolom board: header berwarna fase dari konfigurasi (teks menyesuaikan kontras), dengan aksen
 * titik, judul kapital, dan pil jumlah putih; badan kolom memakai tint warna yang sama.
 */
export function KanbanColumn({
  title,
  count,
  subtitle,
  color,
  highlight,
  variant = "solid",
  className,
  bodyRef,
  children,
}: {
  title: string;
  count: number;
  subtitle?: string;
  color?: string | null;
  /** Keadaan saat kartu diseret di atas kolom. */
  highlight?: "allowed" | "evidence" | "blocked";
  /** solid: header berwarna penuh. soft: header tint dengan bar aksen dan pil jumlah berwarna. */
  variant?: "solid" | "soft";
  className?: string;
  bodyRef?: (element: HTMLElement | null) => void;
  children: React.ReactNode;
}) {
  const accent = resolvePipelineColor(color, "#98A2B3");
  const textColor = pipelineTextColor(accent);
  return (
    <section
      ref={bodyRef}
      data-empty={count === 0 ? "true" : undefined}
      className={cn(
        "flex max-h-full shrink-0 flex-col overflow-hidden rounded-2xl border shadow-[0_1px_2px_rgba(16,24,40,0.05),0_4px_12px_-4px_rgba(16,24,40,0.08)] transition-[background-color,box-shadow] duration-150",
        highlight === "allowed" && "ring-2 ring-primary/30",
        highlight === "evidence" && "ring-2 ring-amber-400/50",
        highlight === "blocked" && "ring-2 ring-destructive/30",
        className,
      )}
      style={{
        width: KANBAN_COLUMN_WIDTH,
        height: count === 0 ? "var(--kanban-fill, auto)" : undefined,
        backgroundColor: highlight === "blocked" ? "rgb(254 242 242)" : variant === "soft" ? "#F8FAFC" : `${accent}14`,
        borderColor: highlight === "blocked" ? "rgb(239 68 68)" : variant === "soft" ? "#EAECF0" : `${accent}40`,
      }}
    >
      {variant === "soft" ? (
        <header className="shrink-0">
          {/* Header penuh selebar kolom dengan warna fase dari konfigurasi; teks menyesuaikan kontras. */}
          <div
            className="flex items-center justify-between gap-3 px-4 py-3.5"
            style={{
              color: textColor,
              backgroundImage: `linear-gradient(135deg, rgba(255,255,255,0.2) 0%, rgba(255,255,255,0) 60%), linear-gradient(${accent}, ${accent})`,
            }}
          >
            <div className="min-w-0">
              <h3 className="truncate text-base leading-6 font-bold" title={title}>{title}</h3>
              {subtitle && <p className="mt-0.5 truncate text-sm font-semibold opacity-90">{subtitle}</p>}
            </div>
            <span className="shrink-0 text-lg leading-none font-bold tabular-nums">{count}</span>
          </div>
        </header>
      ) : (
      <header
        className="shrink-0 px-3.5 py-3"
        style={{
          color: textColor,
          // Warna konfigurasi dengan kilau halus agar header tidak terlihat datar.
          backgroundImage: `linear-gradient(135deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 55%), linear-gradient(${accent}, ${accent})`,
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex min-w-0 items-center gap-2 text-[13px] font-bold tracking-wide uppercase">
            <span className="size-2 shrink-0 rounded-full ring-2" style={{ backgroundColor: textColor, ["--tw-ring-color" as string]: `${textColor}40` }} />
            <span className="truncate" title={title}>{title}</span>
          </h3>
          <span className="min-w-7 shrink-0 rounded-full bg-white px-2 py-0.5 text-center text-[13px] font-bold text-[#344054] shadow-xs">{count}</span>
        </div>
        {subtitle && <p className="mt-1 pl-4 text-xs font-semibold opacity-90">{subtitle}</p>}
      </header>
      )}
      <div className={cn("scrollbar-styled min-h-24 space-y-3 overflow-y-auto overscroll-contain p-3", count === 0 && "flex flex-1 flex-col")}>{children}</div>
    </section>
  );
}
