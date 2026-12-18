"use client";

import { ChevronRight, Phone } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { avatarTone, type MobileRecordItem } from "@/components/crm/mobile-record-list";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { WhatsAppLink } from "@/components/ui/whatsapp-link";
import { cn } from "@/lib/utils";

const QUICK_LIMIT = 4;

export type QuickActionValues = { stageId?: string; typeId?: string; description: string };

/** Ringkasan aktivitas terakhir Lead/Deal yang ditampilkan di popup. */
export type QuickLastActivity = { label: string; at: string; actorName?: string | null; note?: string | null };

const formatActivityTime = (value: string) =>
  new Date(value).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/**
 * Popup quick action mobile untuk satu Lead/Deal: kontak, info ringkas, ubah fase, dan catat aktivitas.
 * Penyimpanan ditangani halaman induk lewat `onSave` (return true bila berhasil agar popup ditutup).
 */
export function MobileQuickActionSheet({
  item,
  onOpenChange,
  phone,
  infos,
  notes,
  lastActivity,
  stageLabel,
  stages,
  currentStageId,
  activityTypes,
  canUpdate,
  saving,
  onSave,
}: {
  item: MobileRecordItem | null;
  onOpenChange: (open: boolean) => void;
  phone?: string | null;
  infos: { label: string; value: string }[];
  /** Catatan pada record (mis. catatan Deal); disembunyikan bila kosong. */
  notes?: string | null;
  lastActivity?: QuickLastActivity | null;
  stageLabel: string;
  stages: { id: string; name: string }[];
  currentStageId?: string | null;
  activityTypes: { id: string; name: string }[];
  canUpdate: boolean;
  saving: boolean;
  onSave: (values: QuickActionValues) => Promise<boolean>;
}) {
  return (
    <Sheet open={!!item} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[92dvh] gap-0 overflow-y-auto rounded-t-2xl md:hidden">
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-neutral-300" aria-hidden="true" />
        {item && (
          <QuickActionBody
            key={item.id}
            item={item}
            phone={phone}
            infos={infos}
            notes={notes}
            lastActivity={lastActivity}
            stageLabel={stageLabel}
            stages={stages}
            currentStageId={currentStageId}
            activityTypes={activityTypes}
            canUpdate={canUpdate}
            saving={saving}
            onSave={onSave}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function QuickActionBody({
  item,
  phone,
  infos,
  notes,
  lastActivity,
  stageLabel,
  stages,
  currentStageId,
  activityTypes,
  canUpdate,
  saving,
  onSave,
}: Omit<Parameters<typeof MobileQuickActionSheet>[0], "item" | "onOpenChange"> & { item: MobileRecordItem }) {
  const [stageId, setStageId] = useState(currentStageId ?? undefined);
  const [typeId, setTypeId] = useState<string>();
  const [description, setDescription] = useState("");
  const [showAllTypes, setShowAllTypes] = useState(false);

  const visibleTypes = showAllTypes ? activityTypes : activityTypes.slice(0, QUICK_LIMIT);
  const stageChanged = !!stageId && stageId !== currentStageId;
  const hasActivity = description.trim().length > 0;
  const missingType = hasActivity && !typeId;
  const canSave = canUpdate && !saving && (stageChanged || hasActivity) && !missingType;

  return (
    <>
      <SheetHeader className="flex-row items-start gap-3 pb-3 pr-12">
        <span className={cn("flex size-14 shrink-0 items-center justify-center rounded-full text-xl font-medium", avatarTone(item.name))} aria-hidden="true">
          {item.name.trim().charAt(0).toUpperCase() || "?"}
        </span>
        <div className="min-w-0 flex-1">
          <SheetTitle className="truncate text-lg font-bold text-[#141B34]">{item.name}</SheetTitle>
          <SheetDescription asChild>
            <div>
              {item.lines.filter(Boolean).map((line, index) => (
                <span key={index} className="block truncate text-[15px] text-[#475467]">
                  {line}
                </span>
              ))}
            </div>
          </SheetDescription>
          <Link href={item.href} className="mt-1 inline-flex items-center text-sm font-medium text-[#0B63F6]">
            Lihat detail <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </SheetHeader>

      <div className="space-y-4 px-4 pb-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="flex h-11 items-center justify-center rounded-xl border border-neutral-200 text-[15px]">
            <WhatsAppLink phone={phone} className="text-[15px] font-medium" />
          </div>
          {phone ? (
            <a href={`tel:${phone}`} className="flex h-11 items-center justify-center gap-2 rounded-xl border border-neutral-200 text-[15px] font-medium text-[#141B34]">
              <Phone className="size-4" aria-hidden="true" /> Telepon
            </a>
          ) : (
            <span className="flex h-11 items-center justify-center gap-2 rounded-xl border border-neutral-200 text-[15px] text-neutral-400" aria-disabled="true">
              <Phone className="size-4" aria-hidden="true" /> Telepon
            </span>
          )}
        </div>

        {infos.length > 0 && (
          <div className="grid grid-cols-2 border-b border-neutral-200 pb-4">
            {infos.map((info, index) => (
              <div key={info.label} className={cn("min-w-0 px-3", index > 0 && "border-l border-neutral-200")}>
                <p className="text-sm text-[#667085]">{info.label}</p>
                <p className="truncate text-base font-semibold text-[#141B34]">{info.value}</p>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-3 border-b border-neutral-200 pb-4">
          {notes?.trim() && (
            <div>
              <p className="text-sm text-[#667085]">Catatan</p>
              <p className="whitespace-pre-line text-[15px] text-[#141B34]">{notes.trim()}</p>
            </div>
          )}
          <div>
            <p className="text-sm text-[#667085]">Aktivitas Terakhir</p>
            {lastActivity ? (
              <div className="mt-1 rounded-xl bg-neutral-50 px-3 py-2.5">
                <p className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[15px] font-semibold text-[#141B34]">{lastActivity.label}</span>
                  <span className="shrink-0 text-xs text-[#667085]">{formatActivityTime(lastActivity.at)}</span>
                </p>
                {lastActivity.note?.trim() && (
                  <p className="mt-1 line-clamp-3 whitespace-pre-line text-sm text-[#344054]">{lastActivity.note.trim()}</p>
                )}
                {lastActivity.actorName && <p className="mt-1 text-xs text-[#667085]">oleh {lastActivity.actorName}</p>}
              </div>
            ) : (
              <p className="text-[15px] text-[#98A2B3]">Belum ada aktivitas</p>
            )}
          </div>
        </div>

        <div className="space-y-1.5 border-b border-neutral-200 pb-4">
          <p className="text-sm text-[#667085]">{stageLabel}</p>
          <Select value={stageId} onValueChange={setStageId} disabled={!canUpdate || stages.length === 0}>
            <SelectTrigger className="h-12 w-full rounded-xl text-base font-semibold">
              <SelectValue placeholder={stages.length === 0 ? "Fase belum tersedia" : "Pilih fase"} />
            </SelectTrigger>
            <SelectContent position="popper">
              {stages.map((stage) => (
                <SelectItem key={stage.id} value={stage.id}>
                  {stage.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-3">
          <p className="text-lg font-bold text-[#141B34]">Update Aktivitas</p>
          <Textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={"Tulis aktivitas terbaru...\nContoh: Sudah dihubungi, tertarik, minta jadwal survey."}
            className="min-h-28 rounded-xl text-base"
            disabled={!canUpdate}
          />
          {activityTypes.length === 0 ? (
            <p className="text-sm text-[#667085]">Belum ada jenis aktivitas aktif.</p>
          ) : (
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Jenis aktivitas">
              {visibleTypes.map((type) => (
                <button
                  key={type.id}
                  type="button"
                  role="radio"
                  aria-checked={typeId === type.id}
                  disabled={!canUpdate}
                  onClick={() => {
                    setTypeId(type.id);
                    if (!description.trim()) setDescription(type.name);
                  }}
                  className={cn(
                    "rounded-full border px-4 py-2 text-sm font-medium",
                    typeId === type.id ? "border-[#0B63F6] bg-[#0B63F6] text-white" : "border-neutral-200 text-[#141B34]",
                  )}
                >
                  {type.name}
                </button>
              ))}
              {activityTypes.length > QUICK_LIMIT && !showAllTypes && (
                <button type="button" onClick={() => setShowAllTypes(true)} className="rounded-full border border-neutral-200 px-4 py-2 text-sm font-medium text-[#141B34]">
                  Lainnya
                </button>
              )}
            </div>
          )}
          {missingType && <p className="text-sm text-[#DC2626]">Pilih jenis aktivitas terlebih dahulu.</p>}
          {!canUpdate && <p className="text-sm text-[#667085]">Anda tidak memiliki izin untuk mengubah data ini.</p>}
        </div>

        <Button
          type="button"
          disabled={!canSave}
          className="h-12 w-full rounded-xl bg-[#0B63F6] text-base hover:bg-[#0755D6]"
          onClick={() => void onSave({ stageId: stageChanged ? stageId : undefined, typeId: hasActivity ? typeId : undefined, description: description.trim() })}
        >
          {saving ? "Menyimpan..." : "Simpan Aktivitas"}
        </Button>
      </div>
    </>
  );
}
