"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollContainer } from "@/components/ui/scroll-container";
import { Skeleton } from "@/components/ui/skeleton";
import { FORM_ENTITY_LABEL, useFormTemplate, useFormTemplateVersions } from "@/hooks/use-form-templates";
import { errorMessage } from "@/hooks/use-projects";
import { cn } from "@/lib/utils";
import { LabelIcon } from "../leads-label/label-icons";
import { ADD_LEAD_DIALOG_WIDTH, FormPreview } from "./form-preview";

const dateTime = (value: string) =>
  new Date(value).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Riwayat versi template: daftar versi di kiri, preview form versi terpilih di kanan. Hanya untuk dilihat. */
export function VersionsDialog({ id, onOpenChange }: { id?: string; onOpenChange: (open: boolean) => void }) {
  const template = useFormTemplate(id);
  const versionsQuery = useFormTemplateVersions(id);
  const versions = versionsQuery.data ?? [];
  const [selectedId, setSelectedId] = useState<string>();
  const selected = versions.find((version) => version.id === selectedId) ?? versions[0];
  const noun = FORM_ENTITY_LABEL[template.data?.entityType ?? "lead"];

  const close = (open: boolean) => {
    if (!open) setSelectedId(undefined);
    onOpenChange(open);
  };

  return (
    <Dialog open={!!id} onOpenChange={close}>
      <DialogContent className={cn("flex max-h-[90vh] flex-col gap-4 overflow-hidden p-4 sm:p-6", ADD_LEAD_DIALOG_WIDTH)}>
        <DialogHeader className="flex-row items-center gap-3 text-left">
          {template.data && <LabelIcon icon={template.data.icon} color={template.data.color} />}
          <div>
            <DialogTitle>Riwayat Versi · {template.data?.name ?? "Template"}</DialogTitle>
            <DialogDescription>
              {`${noun} memakai versi form saat ${noun} dibuat. Versi terkunci tidak berubah walaupun template diedit.`}
            </DialogDescription>
          </div>
        </DialogHeader>

        {versionsQuery.isLoading ? (
          <Skeleton className="h-64 rounded-lg" />
        ) : versionsQuery.isError ? (
          <p className="text-sm text-[#D64545]">{errorMessage(versionsQuery.error, "Gagal memuat riwayat versi.")}</p>
        ) : versions.length === 0 ? (
          <p className="py-10 text-center text-sm text-[#6b6b6b]">Template ini belum memiliki versi.</p>
        ) : (
          <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[240px_minmax(0,1fr)]">
            <ScrollContainer className="max-h-48 space-y-2 pr-1 md:max-h-none">
              {versions.map((version) => (
                <button
                  key={version.id}
                  type="button"
                  onClick={() => setSelectedId(version.id)}
                  className={cn(
                    "w-full rounded-lg border px-3 py-2.5 text-left transition-colors",
                    version.id === selected?.id
                      ? "border-[#0B63F6] bg-[#EEF4FF]"
                      : "border-[#EAECF0] bg-white hover:border-[#C9D9F3] hover:bg-[#F8FAFF]",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#101828]">Versi {version.version}</span>
                    {version.isCurrent && (
                      <span className="rounded-full bg-[#E6F6EC] px-2 py-0.5 text-[10px] font-semibold text-[#1E9E55]">Aktif</span>
                    )}
                    {version.isLocked && <Lock className="ml-auto size-3.5 text-[#98A2B3]" aria-label="Terkunci" />}
                  </span>
                  <span className="mt-1 block text-[11px] text-[#667085]">
                    {dateTime(version.createdAt)}
                    {version.createdBy?.name ? ` · ${version.createdBy.name}` : ""}
                  </span>
                  <span className="mt-0.5 block text-[11px] font-medium text-[#475467]">Dipakai {version.usageCount} {noun}</span>
                </button>
              ))}
            </ScrollContainer>
            <ScrollContainer className="min-h-0 rounded-lg border border-[#EAECF0] bg-[#FBFCFF] p-3">
              {selected && <FormPreview fields={selected.fields} />}
            </ScrollContainer>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
