"use client";

import { ViewingFormDialog } from "@/app/viewings/components/viewing-form-dialog";
import { ViewingScheduleFormFields } from "@/app/viewings/components/viewing-schedule-form-fields";
import { useViewings } from "@/hooks/use-viewings";
import { type ViewingFormData, viewingFormSchema } from "@/schemas/viewing.schema";
import type { Lead } from "@/types/lead";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

function initialValues(lead: Lead): ViewingFormData {
  return {
    customerId: lead.customerId,
    actorId: lead.assignedUser?.id ?? "",
    statusId: "",
    projectId: lead.projectId ?? "",
    unitId: "",
    visitDate: "",
    visitTime: "",
    notes: "",
  };
}

/** Jadwalkan survey dari detail Lead; memakai form yang sama dengan Tambah Visit. */
export function ScheduleSurveyDialog({
  lead,
  open,
  onOpenChange,
}: {
  lead: Lead;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  // Isi form dipasang ulang tiap dialog dibuka agar nilai awal selalu dari Lead terbaru.
  return open ? <SurveyForm lead={lead} onOpenChange={onOpenChange} /> : null;
}

function SurveyForm({ lead, onOpenChange }: { lead: Lead; onOpenChange: (open: boolean) => void }) {
  const { createViewing, isCreating } = useViewings({ enabled: false });
  const form = useForm<ViewingFormData>({ resolver: zodResolver(viewingFormSchema), defaultValues: initialValues(lead) });
  const customerName = `${lead.customer.firstName} ${lead.customer.lastName ?? ""}`.trim();

  const submit = async (data: ViewingFormData) => {
    await createViewing({
      leadId: lead.id,
      customerId: lead.customerId,
      unitId: data.unitId,
      actorId: data.actorId || undefined,
      statusId: data.statusId || undefined,
      scheduledAt: new Date(`${data.visitDate}T${data.visitTime}`).toISOString(),
      name: customerName,
      email: lead.customer.email ?? undefined,
      notes: data.notes?.trim() || undefined,
    });
    onOpenChange(false);
  };

  return (
    <ViewingFormDialog
      open
      onOpenChange={onOpenChange}
      title="Tambah Jadwal Visit"
      description={`Jadwalkan survey atau presentasi untuk ${customerName || "Lead ini"}.`}
      form={form}
      onSubmit={submit}
      saving={isCreating}
      submitLabel="Simpan Jadwal Visit"
    >
      <ViewingScheduleFormFields lockedCustomerLabel={customerName || "Customer Lead"} />
    </ViewingFormDialog>
  );
}
