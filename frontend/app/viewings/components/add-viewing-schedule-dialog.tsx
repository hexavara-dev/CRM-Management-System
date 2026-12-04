"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { LeadSurveyViewingPayload } from "@/hooks/use-leads";
import { type ViewingFormData, viewingFormSchema } from "@/schemas/viewing.schema";
import type { Lead } from "@/types/lead";
import type { Viewing } from "@/types/viewing";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { ViewingScheduleFormFields } from "./viewing-schedule-form-fields";

const EMPTY_FORM: ViewingFormData = {
  customerId: "",
  actorId: "",
  statusId: "",
  projectId: "",
  unitId: "",
  visitDate: "",
  visitTime: "",
  durationMinutes: "60",
  notes: "",
};

function toLocalDateAndTime(value: string) {
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, "0");
  return {
    visitDate: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    visitTime: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  };
}

/** Dialog jadwal Visit yang dipanggil saat Lead masuk fase rencana survey/presentasi. */
export function AddViewingScheduleDialog({
  lead,
  open,
  saving,
  loadingExisting,
  existingViewing,
  onOpenChange,
  onSave,
}: {
  lead?: Lead;
  open: boolean;
  saving: boolean;
  loadingExisting: boolean;
  existingViewing?: Viewing | null;
  onOpenChange: (open: boolean) => void;
  onSave: (viewing: LeadSurveyViewingPayload) => Promise<void>;
}) {
  const form = useForm<ViewingFormData>({ resolver: zodResolver(viewingFormSchema), defaultValues: EMPTY_FORM });
  const customerName = `${lead?.customer.firstName ?? ""} ${lead?.customer.lastName ?? ""}`.trim();

  useEffect(() => {
    if (!open || !lead || loadingExisting) return;
    form.reset({
      ...EMPTY_FORM,
      customerId: lead.customerId,
      projectId: existingViewing?.unit?.variant.product.id ?? lead.projectId ?? "",
      unitId: existingViewing?.unitId ?? "",
      actorId: existingViewing?.actorId ?? lead.assignedUser?.id ?? "",
      statusId: existingViewing?.statusId ?? "",
      ...(existingViewing ? toLocalDateAndTime(existingViewing.scheduledAt) : {}),
      durationMinutes: String(existingViewing?.durationMinutes ?? EMPTY_FORM.durationMinutes),
      notes: existingViewing?.notes ?? "",
    });
  }, [existingViewing, form, lead, loadingExisting, open]);

  const submit = async (data: ViewingFormData) => {
    if (!lead) return;
    await onSave({
      customerId: lead.customerId,
      actorId: data.actorId || undefined,
      statusId: data.statusId || undefined,
      unitId: data.unitId,
      scheduledAt: new Date(`${data.visitDate}T${data.visitTime}`).toISOString(),
      durationMinutes: Number(data.durationMinutes),
      name: customerName || undefined,
      email: lead.customer.email || undefined,
      notes: data.notes,
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="shrink-0 border-b px-6 py-4">
          <DialogTitle>{existingViewing ? "Ubah Jadwal Visit" : "Tambah Jadwal Visit"}</DialogTitle>
          <DialogDescription>{existingViewing ? "Perbarui jadwal survey atau presentasi yang sudah dibuat untuk" : "Jadwalkan survey atau presentasi untuk"} {customerName || "Lead ini"}.</DialogDescription>
        </DialogHeader>
        <FormProvider {...form}>
          <form onSubmit={form.handleSubmit((data) => void submit(data))} className="flex min-h-0 flex-1 flex-col">
            <ViewingScheduleFormFields lockedCustomerLabel={customerName || "Customer Lead"} />
            <DialogFooter className="mx-0 mb-0 shrink-0 rounded-b-xl border-x-0 border-b-0 border-t px-6 py-4">
              <Button type="button" variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>Batal</Button>
              <Button type="submit" disabled={saving}>{saving ? "Menyimpan..." : existingViewing ? "Simpan Perubahan & Pindahkan Fase" : "Simpan Jadwal Visit & Pindahkan Fase"}</Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
