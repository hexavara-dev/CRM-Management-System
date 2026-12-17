"use client";

import { useDraggable, useDroppable, type DragMoveEvent } from "@dnd-kit/core";
import { GripVertical } from "lucide-react";
import type { ComponentProps } from "react";
import { TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

/** Posisi jatuh relatif ke baris tujuan: di atasnya, di bawahnya, atau menjadi sub-nya. */
export type DropMode = "before" | "after" | "into";
export type DropHint = { targetId: string; mode: DropMode } | null;

/** Zona drop "jadikan parent" (tingkat paling atas). */
export const ROOT_DROP_ID = "__wbs_root__";

/** Sepertiga atas = sebelum, sepertiga bawah = sesudah, tengah = jadi sub. */
export function dropModeOf(event: Pick<DragMoveEvent, "active" | "over">): DropMode | null {
  const over = event.over;
  const active = event.active.rect.current.translated;
  if (!over || !active) return null;
  const relative = (active.top + active.height / 2 - over.rect.top) / over.rect.height;
  return relative < 0.3 ? "before" : relative > 0.7 ? "after" : "into";
}

/** Kelas penanda posisi jatuh pada baris/kartu tujuan. */
export function dropHintClass(hint: DropHint, id: string) {
  if (hint?.targetId !== id) return "";
  if (hint.mode === "into") return "bg-primary-surface outline outline-2 -outline-offset-2 outline-primary";
  return hint.mode === "before" ? "shadow-[inset_0_3px_0_0_#1980C0]" : "shadow-[inset_0_-3px_0_0_#1980C0]";
}

/** Pegangan seret; hanya pegangan ini yang memulai drag agar klik sel untuk edit tetap berfungsi. */
export function DragHandle({ id, label, disabled }: { id: string; label: string; disabled?: boolean }) {
  const { attributes, listeners, setNodeRef } = useDraggable({ id, disabled });
  return (
    <button
      ref={setNodeRef}
      type="button"
      aria-label={`Seret ${label}`}
      {...attributes}
      {...listeners}
      disabled={disabled}
      onClick={(event) => event.stopPropagation()}
      className="flex size-5 shrink-0 cursor-grab touch-none items-center justify-center rounded text-ink-subtle hover:bg-neutral-border hover:text-ink-secondary active:cursor-grabbing opacity-0 group-hover:opacity-100 focus-visible:opacity-100 disabled:hidden"
    >
      <GripVertical className="size-4" />
    </button>
  );
}

/** Baris tabel yang bisa menjadi tujuan drop. */
export function DropTableRow({ dropId, disabled, className, ...props }: ComponentProps<typeof TableRow> & { dropId: string; disabled?: boolean }) {
  const { setNodeRef } = useDroppable({ id: dropId, disabled });
  return <TableRow ref={setNodeRef} className={className} {...props} />;
}

/** Kartu/area apa pun yang bisa menjadi tujuan drop. */
export function DropBox({ dropId, disabled, className, ...props }: ComponentProps<"div"> & { dropId: string; disabled?: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: dropId, disabled });
  return <div ref={setNodeRef} className={cn(className, dropId === ROOT_DROP_ID && isOver && "border-primary bg-primary-surface text-primary")} {...props} />;
}
