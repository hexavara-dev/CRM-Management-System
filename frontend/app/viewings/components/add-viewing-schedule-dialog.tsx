"use client";

import type { LeadSurveyViewingPayload } from "@/hooks/use-leads";
import { type ViewingFormData, viewingFormSchema } from "@/schemas/viewing.schema";
import type { Lead } from "@/types/lead";
import type { Viewing } from "@/types/viewing";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { ViewingFormDialog } from "./viewing-form-dialog";
import { ViewingScheduleFormFields } from "./viewing-schedule-form-fields";

const EMPTY_FORM: ViewingFormData = {
  customerId: "",
  actorId: "",
  statusId: "",
  projectId: "",
  unitId: "",
  visitDate: "",
  visitTime: "",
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
      name: customerName || undefined,
      email: lead.customer.email || undefined,
      notes: data.notes,
    });
  };

  return (
    <ViewingFormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={existingViewing ? "Ubah Jadwal Visit" : "Tambah Jadwal Visit"}
      description={`${existingViewing ? "Perbarui jadwal survey atau presentasi yang sudah dibuat untuk" : "Jadwalkan survey atau presentasi untuk"} ${customerName || "Lead ini"}.`}
      form={form}
      onSubmit={submit}
      saving={saving}
      submitLabel={existingViewing ? "Simpan Perubahan & Pindahkan Fase" : "Simpan Jadwal Visit & Pindahkan Fase"}
    >
      <ViewingScheduleFormFields
        lockedCustomerLabel={customerName || "Customer Lead"}
      />
    </ViewingFormDialog>
  );
}
