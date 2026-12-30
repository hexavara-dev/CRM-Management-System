"use client";

import { ChevronDown, ChevronRight, CircleCheck, Equal, FileText, FolderOpen, TriangleAlert } from "lucide-react";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ExpandCollapseToggle } from "@/components/ui/expand-collapse-toggle";
import { HighlightText } from "@/components/ui/highlight-text";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { CostScheduleItem } from "@/hooks/use-cost-schedule";
import { cn } from "@/lib/utils";
import {
  type Column,
  EMPTY_PLAN,
  formatPercent,
  itemTotal,
  monthName,
  monthValue,
  type Period,
  type Plan,
  type Plans,
  shortMonths,
  sumPlan,
  type Targets,
  type Unit,
  type View,
} from "./schedule-plan";

const COLUMN_WIDTH: Record<Period, number> = { week: 96, month: 96 };
const ROW_HEIGHT = 48;
/** Kolom cadangan di luar layar; jangkauan digeser per kelipatan ini agar tidak merender ulang setiap piksel. */
const OVERSCAN = 4;

const formatVolume = (item: CostScheduleItem) =>
  item.isLeaf && Number(item.volume) ? `${Number(item.volume).toLocaleString("id-ID", { maximumFractionDigits: 3 })} ${item.unit ?? ""}`.trim() : "";

/** `pinned`: Volume di kiri dan Total di kanan ikut menempel. */
type Layout = { code: number; name: number; volume: number; total: number; pinned: boolean };
const WIDE: Layout = { code: 136, name: 260, volume: 120, total: 112, pinned: true };
/** Layar HP: Volume dan Total ikut bergeser agar kolom waktu masih terlihat. */
const NARROW: Layout = { code: 92, name: 140, volume: 96, total: 104, pinned: false };

const formatQty = (value: number) => value.toLocaleString("id-ID", { maximumFractionDigits: 3 });
/** Persen → volume pekerjaan (maks. 3 desimal). */
const toVolume = (percent: number, volume: number) => Math.round(((percent * volume) / 100) * 1000) / 1000;

/** "1,5" → 1.5 (volume, maks. 3 desimal); kosong → 0; null bila bukan angka 0 ke atas. */
function parseVolume(text: string) {
  const value = text.trim();
  if (!value) return 0;
  return /^d+([.,]d{1,3})?$/.test(value) ? Number(value.replace(",", ".")) : null;
}

/** "12,5" → 12.5; kosong → 0; null bila bukan angka 0 ke atas dengan maksimal 2 desimal. */
function parsePercent(text: string) {
  const value = text.replace("%", "").trim();
  if (!value) return 0;
  return /^\d{1,3}([.,]\d{1,2})?$/.test(value) ? Number(value.replace(",", ".")) : null;
}

/** Kotak isian persentase; nilainya baru diterapkan saat Enter atau pindah kotak. */
function PercentCell({
  value,
  max,
  min = 0,
  maxReason = "Total pekerjaan maksimal 100%",
  note,
  index,
  label,
  volume,
  onCommit,
}: {
  /** null = tidak terjadwal. */
  value: number | null;
  /** Persentase terbesar yang masih boleh diisi di kotak ini. */
  max: number;
  /** Persentase terkecil selain 0 (target bulan tidak boleh di bawah rincian mingguannya). */
  min?: number;
  /** Penjelasan batas `max` untuk pesan error. */
  maxReason?: string;
  /** Keterangan kecil di bawah kotak (mis. sisa target bulan), beserta tooltip-nya. */
  note?: { text: string; title: string };
  index: number;
  label: string;
  /** Diisi = kotak memakai satuan volume (volume penuh pekerjaan); nilai tetap disimpan sebagai persen. */
  volume?: number;
  onCommit: (value: number) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const locked = max <= 0 && min <= 0;
  // Terkunci saat sedang fokus (mis. Tab dari kotak yang membuat total 100%): buang isian yang tertinggal.
  if (locked && text !== null) setText(null);
  const show = (percent: number) => (volume ? formatQty(toVolume(percent, volume)) : formatPercent(percent));
  const raw = value === null ? "" : volume ? String(toVolume(value, volume)).replace(".", ",") : String(value).replace(".", ",");
  const parsed = text === null ? 0 : volume ? parseVolume(text) : parsePercent(text);
  // Volume diubah ke persen (2 desimal); selisih pembulatan ke batas atas dianggap tepat di batas.
  const converted = parsed === null || !volume ? parsed : Math.round((parsed / volume) * 10000) / 100;
  const typed = converted !== null && converted > max && converted - max <= 0.01 ? max : converted;
  const problem =
    typed === null ? (volume ? "Angka ≥ 0" : "Angka 0–100") : typed > max ? `Sisa ${show(max)}` : typed > 0 && typed < min && text !== null && text !== raw ? `Min ${show(min)}` : null;
  return (
    <div className="flex flex-col items-center justify-center px-1.5" style={{ height: ROW_HEIGHT - 1 }}>
      <input
        type="text"
        inputMode="decimal"
        data-column={index}
        aria-label={label}
        aria-invalid={!!problem}
        disabled={locked}
        title={locked ? "Sudah penuh (total 100% atau target bulan sudah terpenuhi)" : undefined}
        placeholder={volume ? "0" : "0%"}
        value={text ?? (value === null ? "" : show(value))}
        className={cn(
          "h-7 w-full rounded-md border border-neutral-border bg-white px-1 text-center text-xs text-ink tabular-nums outline-none placeholder:text-ink-subtle focus:border-primary focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:bg-neutral-surface",
          value !== null && "border-primary/40 bg-primary-surface font-medium text-primary focus:bg-white",
          problem && "border-danger text-danger focus:border-danger focus:ring-danger",
        )}
        onFocus={(event) => {
          const input = event.currentTarget;
          setText(raw);
          requestAnimationFrame(() => input.select());
        }}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !problem) event.currentTarget.blur();
          if (event.key === "Escape") setText(raw);
        }}
        onBlur={() => {
          setText(null);
          if (text === null || text === raw) return;
          if (typed === null) toast.error(volume ? "Volume tidak disimpan. Isi angka 0 ke atas, maksimal 3 angka di belakang koma." : "Persentase tidak disimpan. Isi angka 0–100, maksimal 2 angka di belakang koma.");
          else if (typed > max) toast.error(`${volume ? "Volume" : "Persentase"} tidak disimpan. ${maxReason}, sisa yang bisa diisi ${show(max)}.`);
          else if (typed > 0 && typed < min) toast.error(`Target tidak disimpan. Rincian mingguan bulan ini sudah ${show(min)}, kurangi mingguannya dulu.`);
          else onCommit(typed);
        }}
      />
      {problem ? (
        <span className="text-[10px] leading-3 whitespace-nowrap text-danger">{problem}</span>
      ) : (
        note && (
          <span className="text-[10px] leading-3 whitespace-nowrap text-ink-muted" title={note.title}>
            {note.text}
          </span>
        )
      )}
    </div>
  );
}

type RowProps = {
  item: CostScheduleItem;
  plan: Plan;
  /** Pekerjaan paling bawah: target per bulan. Induk: nilai bulanan gabungan sub-pekerjaan. */
  target: Plan;
  period: Period;
  byMonth: Map<string, string[]>;
  columns: Column[];
  before: boolean;
  after: boolean;
  layout: Layout;
  collapsed: boolean;
  editing: boolean;
  view: View;
  unit: Unit;
  /** Posisi kolom pertama di `columns` terhadap seluruh kolom. */
  offset: number;
  /** Petunjuk "klik di sini" pada kolom pertama yang terlihat. */
  hint: boolean;
  /** Kata pencarian; ditandai kuning pada kode dan nama pekerjaan. */
  query: string;
  onCollapse: (id: string) => void;
  onToggle: (id: string, column: Column) => void;
  onFill: (id: string, column: Column, percent: number) => void;
  onEven: (id: string) => void;
};

const ScheduleRow = memo(function ScheduleRow({
  item,
  plan,
  target,
  period,
  byMonth,
  columns,
  before,
  after,
  layout,
  collapsed,
  editing,
  view,
  unit,
  offset,
  hint,
  query,
  onCollapse,
  onToggle,
  onFill,
  onEven,
}: RowProps) {
  // Pekerjaan tingkat 1: judul kelompok berlatar abu-abu, dengan ringkasan jadwal sub-pekerjaannya.
  const isGroup = !item.isLeaf && item.level === 1;
  const border = "border-b border-neutral-border";
  const idle = isGroup ? "bg-neutral-surface" : "bg-white";
  // Induk: jumlah nilai bulanan gabungan; pekerjaan paling bawah: target atau jumlah mingguan per bulan.
  const total = item.isLeaf ? itemTotal(plan, target, byMonth) : sumPlan(target);
  const short = item.isLeaf ? shortMonths(plan, target, byMonth) : [];
  // Satuan volume hanya untuk pekerjaan paling bawah yang punya volume; selain itu tetap persen.
  const volume = unit === "volume" && item.isLeaf && Number(item.volume) > 0 ? Number(item.volume) : undefined;
  const show = (percent: number) => (volume ? formatQty(toVolume(percent, volume)) : formatPercent(percent));
  return (
    <tr style={{ height: ROW_HEIGHT }}>
      <td className={cn("sticky left-0 z-10 bg-white px-2", border)}>
        <div className="flex items-center gap-1.5 text-ink-secondary" style={{ paddingLeft: (item.level - 1) * 8 }}>
          {item.isLeaf ? (
            <FileText className="size-4 shrink-0" />
          ) : (
            <button
              type="button"
              aria-expanded={!collapsed}
              aria-label={`${collapsed ? "Buka" : "Tutup"} ${item.description}`}
              className="flex shrink-0 cursor-pointer items-center gap-1 rounded hover:bg-neutral-focus"
              onClick={() => onCollapse(item.id)}
            >
              {collapsed ? <ChevronRight className="size-4" /> : <ChevronDown className="size-4" />}
              <FolderOpen className="size-4 text-primary" />
            </button>
          )}
          <span className="whitespace-nowrap tabular-nums">
            <HighlightText text={item.code} query={query} />
          </span>
        </div>
      </td>
      <td className={cn("sticky z-10 bg-white px-3", border)} style={{ left: layout.code }}>
        <p className={cn("line-clamp-2 leading-tight text-ink", isGroup && "font-semibold")} title={item.description}>
          <HighlightText text={item.description} query={query} />
        </p>
      </td>
      <td
        className={cn("truncate border-x px-3 text-ink-secondary tabular-nums", border, idle, layout.pinned && "sticky z-10")}
        style={layout.pinned ? { left: layout.code + layout.name } : undefined}
        title={formatVolume(item)}
      >
        {formatVolume(item)}
      </td>
      {before && <td className={cn(border, idle)} />}
      {columns.map((column, index) => {
        const isMonth = period === "month";
        const weekly = sumPlan(plan, column.weeks);
        const weeksPlanned = column.weeks.filter((week) => week in plan).length;
        // Bulanan: target atau jumlah mingguan (induk: gabungan). Mingguan: angka minggunya.
        const value = isMonth
          ? item.isLeaf
            ? monthValue(plan, target, column.month, column.weeks)
            : column.month in target
              ? target[column.month]
              : null
          : weeksPlanned > 0
            ? weekly
            : null;
        const goal = item.isLeaf ? target[column.month] : undefined;
        const missing = item.isLeaf && goal !== undefined && goal > 0 ? Math.round((goal - sumPlan(plan, byMonth.get(column.month) ?? [])) * 100) / 100 : 0;
        if (view === "percent") {
          const base = cn("border-r p-0 text-center text-xs tabular-nums", border);
          if (editing && item.isLeaf) {
            const max = isMonth
              ? Math.round((100 - total + (value ?? 0)) * 100) / 100
              : goal !== undefined && goal > 0
                ? Math.round((missing + weekly) * 100) / 100
                : Math.round((100 - total + weekly) * 100) / 100;
            return (
              <td key={column.key} className={cn(base, idle, isMonth && missing > 0 && "bg-warning-bg/40")}>
                <PercentCell
                  value={value}
                  max={max}
                  min={isMonth ? sumPlan(plan, column.weeks) : 0}
                  maxReason={!isMonth && goal !== undefined && goal > 0 ? `Target bulan ini ${formatPercent(goal)}` : undefined}
                  note={
                    !isMonth && goal !== undefined && goal > 0
                      ? { text: `Sisa ${formatPercent(missing)} / ${formatPercent(goal)}`, title: `Target ${monthName(column.month)} ${formatPercent(goal)}, sisa yang belum dirinci ${formatPercent(missing)}` }
                      : !isMonth && goal === 0
                        ? { text: "Bulan ditandai", title: `${monthName(column.month)} ditandai di Gantt tanpa target` }
                        : undefined
                  }
                  index={offset + index}
                  volume={volume}
                  label={`${volume ? "Volume" : "Persentase"} ${item.code} ${item.description}, ${column.label} ${column.group}`}
                  onCommit={(percent) => onFill(item.id, column, percent)}
                />
              </td>
            );
          }
          return (
            <td
              key={column.key}
              className={cn(base, value === null ? cn(idle, "text-ink-subtle") : item.isLeaf ? "bg-primary-surface font-medium text-primary" : "bg-primary-surface/50 text-ink-secondary", isGroup && "font-semibold")}
            >
              {value === null ? "—" : show(value)}
              {isMonth && missing > 0 && (
                <span className="block text-[10px] leading-3 font-normal text-warning" title={`Rincian mingguan baru ${formatPercent(goal! - missing)} dari target ${formatPercent(goal!)}`}>
                  Mingguan kurang {formatPercent(missing)}
                </span>
              )}
            </td>
          );
        }
        // Gantt. Bulanan: penuh bila bulan ditandai/bertarget. Mingguan: minggu ditandai; bulan yang hanya bertarget tampil samar.
        const marked = isMonth ? value !== null : weeksPlanned > 0;
        const full = isMonth ? marked : weeksPlanned === column.weeks.length;
        const pending = !isMonth && !marked && item.isLeaf && goal !== undefined;
        const fill = pending ? "bg-primary/15" : !marked ? idle : item.isLeaf ? (full ? "bg-primary" : "bg-primary/45") : full ? "bg-primary/30" : "bg-primary/15";
        const cell = cn("border-r p-0", border, fill);
        if (!editing || !item.isLeaf) return <td key={column.key} className={cell} title={pending ? "Bulan ini punya target, minggunya belum ditandai" : undefined} />;
        return (
          <td key={column.key} className={cell}>
            <button
              type="button"
              aria-pressed={full ? true : marked ? "mixed" : false}
              aria-label={`${item.code} ${item.description}, ${column.label} ${column.group}`}
              className={cn(
                "block w-full cursor-pointer px-2 text-left text-[11px] leading-tight text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-pressed",
                marked ? "hover:bg-white/25" : "hover:bg-primary-surface",
              )}
              style={{ height: ROW_HEIGHT - 1 }}
              onClick={() => onToggle(item.id, column)}
            >
              {hint && index === 0 && !before && "*Klik di sini untuk plot jadwal"}
            </button>
          </td>
        );
      })}
      {after && <td className={cn(border, idle)} />}
      {view === "percent" && (
        <td className={cn("border-l px-3 tabular-nums", border, idle, layout.pinned && "sticky right-0 z-10")}>
          <span
            className={cn("flex items-center justify-between gap-1", item.isLeaf ? "font-medium text-ink" : "text-ink-secondary", isGroup && "font-semibold")}
            title={
              item.isLeaf && total < 100
                ? `Belum dijadwalkan ${formatPercent(Math.round((100 - total) * 100) / 100)}`
                : short.length > 0
                  ? `Mingguan belum disetting: ${short.map((entry) => `${monthName(entry.month)} kurang ${formatPercent(entry.missing)}`).join(", ")}`
                  : undefined
            }
          >
            {formatPercent(total)}
            {item.isLeaf && editing && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button type="button" onClick={() => onEven(item.id)} aria-label={`Bagi rata ${item.code}`} className="ml-auto cursor-pointer rounded p-0.5 text-ink-subtle hover:bg-primary-surface hover:text-primary">
                    <Equal className="size-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>{period === "month" ? "Bagi rata 100% ke bulan yang ditandai" : "Bagi rata target bulan ke minggu-minggunya"}</TooltipContent>
              </Tooltip>
            )}
            {item.isLeaf &&
              (total >= 100 && short.length === 0 ? (
                <CircleCheck className="size-4 shrink-0 text-success" aria-label="Lengkap" />
              ) : (
                <TriangleAlert className="size-4 shrink-0 text-warning" aria-label={total < 100 ? "Belum 100%" : "Mingguan belum disetting"} />
              ))}
          </span>
        </td>
      )}
    </tr>
  );
});

/**
 * Tabel jadwal: No., Work item, dan Volume tetap di kiri, kolom waktu digeser horizontal.
 * Hanya kolom yang terlihat yang dirender; sisanya diganti satu kolom kosong selebar kolom yang dilewati.
 */
export function ScheduleTable({
  items,
  plans,
  parents,
  targets,
  monthly,
  byMonth,
  columns,
  period,
  view,
  unit,
  today,
  editing,
  showHint,
  collapsed,
  query,
  onCollapse,
  onCollapseAll,
  onToggle,
  onFill,
  onEven,
}: {
  items: CostScheduleItem[];
  plans: Plans;
  parents: Plans;
  targets: Targets;
  /** Nilai bulanan gabungan setiap induk. */
  monthly: Plans;
  byMonth: Map<string, string[]>;
  columns: Column[];
  period: Period;
  view: View;
  unit: Unit;
  today: string;
  editing: boolean;
  showHint: boolean;
  collapsed: Set<string>;
  query: string;
  onCollapse: (id: string) => void;
  /** true = tutup semua induk, false = buka semua. */
  onCollapseAll: (all: boolean) => void;
  onToggle: (id: string, column: Column) => void;
  onFill: (id: string, column: Column, percent: number) => void;
  onEven: (id: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [first, setFirst] = useState(0);
  /** Tanggal di tepi kiri; dipertahankan saat berganti Mingguan/Bulanan. */
  const anchor = useRef<string | null>(null);

  const layout = width < 640 ? NARROW : WIDE;
  const totalWidth = view === "percent" ? layout.total : 0;
  const fixed = layout.code + layout.name + layout.volume + totalWidth;
  const stickyWidth = layout.code + layout.name + (layout.pinned ? layout.volume : 0);
  // Proyek pendek: kolom melebar mengisi layar.
  const columnWidth = Math.max(COLUMN_WIDTH[period], Math.floor((width - fixed) / columns.length));
  const start = Math.min(first, columns.length - 1);
  const count = Math.ceil(width / columnWidth) + OVERSCAN * 3;
  const visible = useMemo(() => columns.slice(start, start + count), [columns, count, start]);
  const rest = columns.length - start - visible.length;

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    setWidth(element.clientWidth);
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const onScroll = useCallback(() => {
    const left = scroller.current?.scrollLeft ?? 0;
    const index = Math.min(Math.floor(left / columnWidth), columns.length - 1);
    anchor.current = columns[index].start;
    const next = Math.max(0, Math.floor(index / OVERSCAN) * OVERSCAN - OVERSCAN);
    // Kotak yang sedang diisi akan hilang dari tabel: terapkan dulu isinya.
    const input = document.activeElement;
    if (input instanceof HTMLInputElement && scroller.current?.contains(input)) {
      const column = Number(input.dataset.column);
      if (column < next || column >= next + count) input.blur();
    }
    setFirst(next);
  }, [columnWidth, columns, count]);

  // Pertama dibuka: geser ke minggu berjalan. Ganti periode: tetap di tanggal yang sama.
  const ready = width > 0;
  // Dependensi sengaja terbatas: hanya saat siap atau berganti periode, bukan setiap lebar berubah
  useEffect(() => {
    if (!ready || !scroller.current) return;
    const target = anchor.current ?? today;
    const index = columns.findIndex((column) => column.end >= target);
    scroller.current.scrollLeft = Math.max(index, 0) * columnWidth;
    onScroll();
  }, [ready, period]);

  const groups: { group: string; span: number }[] = [];
  for (const column of visible) {
    const last = groups.at(-1);
    if (last?.group === column.group) last.span++;
    else groups.push({ group: column.group, span: 1 });
  }
  const firstLeaf = showHint ? items.find((item) => item.isLeaf)?.id : undefined;
  const head = "border-b border-neutral-border bg-neutral-surface font-medium text-ink-secondary";

  return (
    <div
      ref={scroller}
      onScroll={onScroll}
      className="scrollbar-styled max-h-[70vh] min-h-64 overflow-auto rounded-xl border border-neutral-border bg-white"
      // Kotak yang difokus lewat Tab tidak tertutup header dan kolom yang menempel
      style={{ scrollPadding: `80px ${layout.pinned ? totalWidth : 0}px 0 ${stickyWidth}px` }}
    >
      <table className="table-fixed border-separate border-spacing-0 text-sm" style={{ width: fixed + columns.length * columnWidth }}>
        <colgroup>
          <col style={{ width: layout.code }} />
          <col style={{ width: layout.name }} />
          <col style={{ width: layout.volume }} />
          {start > 0 && <col style={{ width: start * columnWidth }} />}
          {visible.map((column) => (
            <col key={column.key} style={{ width: columnWidth }} />
          ))}
          {rest > 0 && <col style={{ width: rest * columnWidth }} />}
          {totalWidth > 0 && <col style={{ width: totalWidth }} />}
        </colgroup>
        <thead>
          <tr className="h-10">
            <th colSpan={layout.pinned ? 3 : 2} className={cn("sticky top-0 left-0 z-30 border-r px-2 text-left", head)}>
              <ExpandCollapseToggle onChange={onCollapseAll} disabled={!!query} />
            </th>
            {!layout.pinned && <th aria-hidden="true" className={cn("sticky top-0 z-20 border-r", head)} />}
            {start > 0 && <th aria-hidden="true" className={cn("sticky top-0 z-20", head)} />}
            {groups.map(({ group, span }) => (
              <th key={group} colSpan={span} className={cn("sticky top-0 z-20 border-r text-left", head)}>
                <span className="sticky inline-block px-3" style={{ left: stickyWidth }}>
                  {group}
                </span>
              </th>
            ))}
            {rest > 0 && <th aria-hidden="true" className={cn("sticky top-0 z-20", head)} />}
            {totalWidth > 0 && <th aria-hidden="true" className={cn("sticky top-0 border-l", head, layout.pinned ? "right-0 z-30" : "z-20")} />}
          </tr>
          <tr className="h-10">
            <th className={cn("sticky top-10 left-0 z-30 px-3 text-left", head)}>No.</th>
            <th className={cn("sticky top-10 z-30 px-3 text-left", head)} style={{ left: layout.code }}>
              Work item
            </th>
            <th
              className={cn("sticky top-10 border-x px-3 text-left", head, layout.pinned ? "z-30" : "z-20")}
              style={layout.pinned ? { left: layout.code + layout.name } : undefined}
            >
              Volume
            </th>
            {start > 0 && <th aria-hidden="true" className={cn("sticky top-10 z-20", head)} />}
            {visible.map((column) => {
              const current = column.start <= today && today <= column.end;
              return (
                <th
                  key={column.key}
                  aria-current={current ? "date" : undefined}
                  className={cn("sticky top-10 z-20 border-r px-1 text-center text-xs whitespace-nowrap", head, current && "bg-primary-surface font-semibold text-primary")}
                >
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="block cursor-default">{column.label}</span>
                    </TooltipTrigger>
                    <TooltipContent>{column.range}</TooltipContent>
                  </Tooltip>
                </th>
              );
            })}
            {rest > 0 && <th aria-hidden="true" className={cn("sticky top-10 z-20", head)} />}
            {totalWidth > 0 && <th className={cn("sticky top-10 border-l px-3 text-left", head, layout.pinned ? "right-0 z-30" : "z-20")}>Total</th>}
          </tr>
        </thead>
        <tbody>
          {ready &&
            items.map((item) => (
              <ScheduleRow
                key={item.id}
                item={item}
                plan={(item.isLeaf ? plans : parents)[item.id] ?? EMPTY_PLAN}
                target={(item.isLeaf ? targets : monthly)[item.id] ?? EMPTY_PLAN}
                period={period}
                byMonth={byMonth}
                columns={visible}
                before={start > 0}
                after={rest > 0}
                layout={layout}
                collapsed={collapsed.has(item.id)}
                editing={editing}
                view={view}
                unit={unit}
                offset={start}
                hint={item.id === firstLeaf}
                query={query}
                onEven={onEven}
                onCollapse={onCollapse}
                onToggle={onToggle}
                onFill={onFill}
              />
            ))}
        </tbody>
      </table>
    </div>
  );
}
