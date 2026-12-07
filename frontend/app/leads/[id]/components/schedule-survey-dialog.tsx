"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormInput } from "@/components/ui/form-input";
import FormSelect from "@/components/ui/form-select";
import { FormTextarea } from "@/components/ui/form-textarea";
import { Input } from "@/components/ui/input";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useStatuses } from "@/hooks/use-statuses";
import { useUsers } from "@/hooks/use-users";
import { useViewings } from "@/hooks/use-viewings";
import api from "@/lib/api";
import type { Lead } from "@/types/lead";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { z } from "zod";

const surveyFormSchema = z.object({
  unitId: z.string().min(1, "Unit wajib dipilih"),
  actorId: z.string().min(1, "PIC Visit/Sales wajib dipilih"),
  statusId: z.string().min(1, "Status wajib dipilih"),
  scheduledDate: z.string().min(1, "Tanggal survey wajib diisi"),
  notes: z.string().max(10000, "Catatan maksimal 10.000 karakter").optional(),
});

type SurveyFormData = z.infer<typeof surveyFormSchema>;

type Unit = {
  id: string;
  code: string;
  name: string | null;
  variant: { name: string };
  typeVariant: { name: string };
};

const surveyStatusNames = new Set([
  "terjadwal",
  "reschedule",
  "selesai",
  "dibatalkan",
  // Existing tenants receive these names after the included migration runs.
  "direncanakan",
  "perlu reschedule",
  "sudah visit",
  "gagal",
]);

function toDateInputValue(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function displaySurveyStatus(name: string) {
  const normalized = name.trim().toLowerCase();
  if (normalized === "direncanakan") return "Terjadwal";
  if (normalized === "perlu reschedule") return "Reschedule";
  if (normalized === "sudah visit") return "Selesai";
  if (normalized === "gagal") return "Dibatalkan";
  return name;
}

export function ScheduleSurveyDialog({
  lead,
  open,
  onOpenChange,
}: {
  lead: Lead;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { users } = useUsers();
  const { statuses } = useStatuses({ additionalParams: { type: "viewing" } });
  const { createViewing, isCreating } = useViewings({ enabled: false });
  const [unitSearch, setUnitSearch] = useState("");
  const debouncedUnitSearch = useDebouncedValue(unitSearch);
  const projectId = lead.projectId;

  const unitsQuery = useQuery({
    queryKey: ["survey-units", projectId, debouncedUnitSearch],
    queryFn: async () =>
      (
        await api.get<{ data: Unit[] }>("/api/units", {
          params: {
            page: 1,
            limit: 100,
            productId: projectId,
            ...(debouncedUnitSearch ? { search: debouncedUnitSearch } : {}),
          },
        })
      ).data.data,
    enabled: open && Boolean(projectId),
  });

  const surveyStatuses = useMemo(() => {
    const uniqueStatuses = new Map<string, (typeof statuses)[number]>();
    for (const status of statuses) {
      if (!surveyStatusNames.has(status.name.trim().toLowerCase())) continue;
      const label = displaySurveyStatus(status.name);
      if (!uniqueStatuses.has(label)) uniqueStatuses.set(label, status);
    }
    return [...uniqueStatuses.values()];
  }, [statuses]);
  const defaultStatusId = useMemo(
    () =>
      surveyStatuses.find(
        (status) => displaySurveyStatus(status.name) === "Terjadwal",
      )?.id ?? surveyStatuses.find((status) => status.isDefaultStatus)?.id ?? "",
    [surveyStatuses],
  );

  const form = useForm<SurveyFormData>({
    resolver: zodResolver(surveyFormSchema),
    defaultValues: {
      unitId: "",
      actorId: lead.assignedUser?.id ?? "",
      statusId: "",
      scheduledDate: toDateInputValue(new Date()),
      notes: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    setUnitSearch("");
    form.reset({
      unitId: "",
      actorId: lead.assignedUser?.id ?? "",
      statusId: defaultStatusId,
      scheduledDate: toDateInputValue(new Date()),
      notes: "",
    });
  }, [defaultStatusId, form, lead.assignedUser?.id, open]);

  const unitOptions = (unitsQuery.data ?? []).map((unit) => ({
    value: unit.id,
    label: `${unit.code}${unit.name ? ` - ${unit.name}` : ""} (${unit.variant.name} - ${unit.typeVariant.name})`,
  }));
  const salesOptions = users.map((user) => ({
    value: user.id,
    label: user.name || user.email,
  }));
  const statusOptions = surveyStatuses.map((status) => ({
    value: status.id,
    label: displaySurveyStatus(status.name),
  }));
  const customerName = `${lead.customer.firstName} ${lead.customer.lastName ?? ""}`.trim();

  const submit = async (data: SurveyFormData) => {
    if (!projectId) return;
    await createViewing({
      leadId: lead.id,
      customerId: lead.customer.id,
      unitId: data.unitId,
      actorId: data.actorId,
      statusId: data.statusId,
      scheduledDate: data.scheduledDate,
      name: customerName,
      email: lead.customer.email ?? undefined,
      notes: data.notes?.trim() || undefined,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-3xl flex-col overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b px-6 py-4">
          <DialogTitle className="flex items-center gap-2">
            <CalendarDays className="size-5 text-[#1769FF]" />
            Jadwalkan Survey
          </DialogTitle>
          <DialogDescription>
            Buat jadwal survey untuk Lead ini. Field bertanda wajib harus diisi.
          </DialogDescription>
        </DialogHeader>
        <FormProvider {...form}>
          <form
            onSubmit={form.handleSubmit(submit)}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="grid min-h-0 grid-cols-1 gap-4 overflow-x-hidden overflow-y-auto px-6 py-5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium">Nama Customer</label>
                <Input value={customerName} readOnly className="bg-muted" />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium">Proyek</label>
                <Input value={lead.project?.name ?? ""} readOnly className="bg-muted" placeholder="Lead belum memiliki proyek" />
              </div>
              <FormSelect
                name="unitId"
                label="Unit"
                placeholder={projectId ? "Pilih unit" : "Lead belum memiliki proyek"}
                options={unitOptions}
                searchable
                filterOptionsBySearch={false}
                searchValue={unitSearch}
                searchPlaceholder="Cari kode atau nama unit..."
                onSearchChange={setUnitSearch}
                isLoading={unitsQuery.isFetching}
                disabled={!projectId}
                portalInsideDialog
              />
              <FormSelect
                name="actorId"
                label="PIC Visit/Sales"
                placeholder="Pilih PIC"
                options={salesOptions}
                disabled={salesOptions.length === 0}
                portalInsideDialog
              />
              <FormInput
                name="scheduledDate"
                label="Tanggal Survey"
                type="date"
              />
              <FormSelect
                name="statusId"
                label="Status"
                placeholder="Pilih status"
                options={statusOptions}
                disabled={statusOptions.length === 0}
                portalInsideDialog
              />
              <div className="sm:col-span-2">
                <FormTextarea
                  name="notes"
                  label="Notes"
                  placeholder="Tambahkan catatan survey..."
                  rows={4}
                />
              </div>
            </div>
            <DialogFooter className="shrink-0 border-t px-6 py-4">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isCreating}>
                Batal
              </Button>
              <Button type="submit" disabled={isCreating || !projectId || statusOptions.length === 0}>
                {isCreating ? "Menyimpan..." : "Simpan Jadwal Survey"}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
