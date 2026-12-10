"use client";

import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ErrorText } from "@/components/ui/error-text";
import FormSelect from "@/components/ui/form-select";
import { Input } from "@/components/ui/input";
import { LabelText } from "@/components/ui/label-text";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage, useProjects } from "@/hooks/use-projects";
import {
  reservationErrorMessage,
  useAvailableReservationUnits,
  useCreateReservation,
  useReservationLeadOptions,
} from "@/hooks/use-reservations";
import { useUsers } from "@/hooks/use-users";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { Controller, FormProvider, useForm } from "react-hook-form";
import { z } from "zod";
import { ReservationPriceInput } from "./reservation-price-input";
import type { Reservation } from "@/components/reservation/reservation-types";

const reservationSchema = z.object({
  unitId: z.string().min(1, "Pilih unit yang tersedia."),
  salesId: z.string().min(1, "Pilih sales."),
  leadId: z.string().min(1, "Pilih pemesan dari data leads."),
  price: z
    .string()
    .regex(/^\d+$/, "Harga wajib berupa angka bulat.")
    .refine(
      (value) => Number.isSafeInteger(Number(value)),
      "Harga terlalu besar.",
    ),
  notes: z.string().max(10000, "Catatan maksimal 10.000 karakter."),
});

type ReservationFormData = z.infer<typeof reservationSchema>;

const initialValues: ReservationFormData = {
  unitId: "",
  salesId: "",
  leadId: "",
  price: "",
  notes: "",
};

export type ReservationUnitSelection = {
  projectId: string;
  projectName: string;
  unitId: string;
  unitLabel: string;
  price: number;
};

export function CreateReservationDialog({
  open,
  onOpenChange,
  onCreated,
  initialSelection,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (reservation: Reservation) => void;
  initialSelection?: ReservationUnitSelection;
}) {
  const { user } = useAuth();
  const projectsQuery = useProjects({ page: 1, limit: 100, isActive: true });
  const { users, isLoading: usersLoading } = useUsers();
  const [projectId, setProjectId] = useState(initialSelection?.projectId ?? "");
  const unitsQuery = useAvailableReservationUnits(projectId || undefined);
  const createReservation = useCreateReservation();
  const leadsQuery = useReservationLeadOptions(open);
  const leadError = leadsQuery.isError
    ? errorMessage(leadsQuery.error, "Gagal memuat data leads.")
    : undefined;
  const form = useForm<ReservationFormData>({
    resolver: zodResolver(reservationSchema),
    defaultValues: initialSelection
      ? {
          ...initialValues,
          unitId: initialSelection.unitId,
          price: String(initialSelection.price),
        }
      : initialValues,
  });
  const salesOptions = users.map((sales) => ({
      value: sales.id,
      label: `${sales.name || sales.email} · ${sales.email}`,
    }));
  const resetForm = form.reset;

  useEffect(() => {
    if (open && user?.id && !form.getValues("salesId")) {
      form.setValue("salesId", user.id);
    }
  }, [form, open, user?.id]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetForm(initialValues);
      setProjectId("");
    }
    onOpenChange(nextOpen);
  };

  const handleProjectChange = (nextProjectId: string) => {
    setProjectId(nextProjectId);
    form.setValue("unitId", "", { shouldDirty: true });
    form.setValue("price", "", { shouldDirty: true });
    form.clearErrors(["unitId", "price"]);
  };

  const handleSubmit = form.handleSubmit(async (values) => {
    try {
      const selectedUnit = unitsQuery.data?.find((unit) => unit.id === values.unitId);
      // Sama dengan backend: minimal harga jual resmi dari Pricing.
      const minimum = initialSelection?.price ?? selectedUnit?.typeVariant.currentPrice ?? 0;
      if (Number(values.price) < minimum) {
        form.setError("price", {
          type: "min",
          message: `Harga jual tidak boleh lebih rendah dari harga jual resmi ${new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(minimum)}.`,
        });
        return;
      }
      const reservation = await createReservation.mutateAsync({
        unitId: values.unitId,
        leadId: values.leadId,
        salesId: values.salesId,
        price: Number(values.price),
        ...(values.notes.trim() ? { notes: values.notes.trim() } : {}),
      });
      handleOpenChange(false);
      onCreated(reservation);
    } catch {
      // The mutation displays an actionable server message.
    }
  });

  const projectError = projectsQuery.isError
    ? errorMessage(projectsQuery.error, "Gagal memuat proyek.")
    : undefined;
  const unitError = unitsQuery.isError
    ? errorMessage(unitsQuery.error, "Gagal memuat unit tersedia.")
    : undefined;
  const mutationError = createReservation.isError
    ? reservationErrorMessage(createReservation.error)
    : undefined;
  const selectedUnitAvailable =
    !initialSelection ||
    unitsQuery.data?.some((unit) => unit.id === initialSelection.unitId);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="shrink-0 border-b px-6 py-4">
          <DialogTitle>Buat Reservasi</DialogTitle>
          <DialogDescription>
            {initialSelection
              ? "Lengkapi detail pemesan untuk unit yang dipilih."
              : "Pilih unit tersedia dan isi detail pemesan."}
          </DialogDescription>
        </DialogHeader>

        <FormProvider {...form}>
          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
              <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <LabelText htmlFor="reservation-project">Project</LabelText>
                {initialSelection ? (
                  <Input
                    id="reservation-project"
                    value={initialSelection.projectName}
                    readOnly
                    className="h-9 bg-muted/40"
                  />
                ) : (
                  <SearchableSelect
                    id="reservation-project"
                    value={projectId || undefined}
                    onChange={(value) => value && handleProjectChange(value)}
                    clearable={false}
                    placeholder={projectsQuery.isLoading ? "Memuat proyek..." : "Pilih project"}
                    searchPlaceholder="Cari project..."
                    loading={projectsQuery.isLoading}
                    options={(projectsQuery.data?.data ?? []).map((project) => ({
                      value: project.id,
                      label: project.name,
                    }))}
                    disabled={projectsQuery.isLoading || !!projectError}
                    triggerClassName="h-9 text-sm"
                  />
                )}
                {!initialSelection && projectError && (
                  <ErrorText>{projectError}</ErrorText>
                )}
                {!initialSelection &&
                  !projectsQuery.isLoading &&
                  !projectError &&
                  (projectsQuery.data?.data.length ?? 0) === 0 && (
                    <ErrorText>Belum ada project aktif.</ErrorText>
                  )}
              </div>

              {initialSelection ? (
                <div className="space-y-2">
                  <LabelText htmlFor="reservation-unit">
                    Unit tersedia
                  </LabelText>
                  <Input
                    id="reservation-unit"
                    value={initialSelection.unitLabel}
                    readOnly
                    className="h-9 bg-muted/40"
                  />
                  {!unitsQuery.isLoading &&
                    !unitError &&
                    !selectedUnitAvailable && (
                      <ErrorText>
                        Unit ini sudah tidak tersedia untuk reservasi.
                      </ErrorText>
                    )}
                  {unitError && <ErrorText>{unitError}</ErrorText>}
                </div>
              ) : (
                <Controller
                  control={form.control}
                  name="unitId"
                  render={({ field, fieldState }) => (
                    <div className="space-y-2">
                      <LabelText htmlFor="reservation-unit">
                        Unit tersedia
                      </LabelText>
                      <SearchableSelect
                        id="reservation-unit"
                        value={field.value || undefined}
                        onChange={(unitId) => {
                          if (!unitId) return;
                          field.onChange(unitId);
                          form.clearErrors("unitId");
                          void form.trigger("unitId");
                          const unit = unitsQuery.data?.find(
                            (item) => item.id === unitId,
                          );
                          if (unit) {
                            form.setValue(
                              "price",
                              String(unit.variant.currentPrice),
                              {
                                shouldValidate: true,
                              },
                            );
                          }
                        }}
                        clearable={false}
                        invalid={!!fieldState.error}
                        placeholder={
                          !projectId
                            ? "Pilih project dahulu"
                            : unitsQuery.isLoading
                              ? "Memuat unit..."
                              : "Pilih unit"
                        }
                        searchPlaceholder="Cari kode unit atau lokasi..."
                        loading={unitsQuery.isLoading}
                        options={(unitsQuery.data ?? []).map((unit) => ({
                          value: unit.id,
                          label: `${unit.code} · ${unit.category.path || unit.category.name}`,
                        }))}
                        disabled={
                          !projectId || unitsQuery.isLoading || !!unitError
                        }
                        triggerClassName="h-9 text-sm"
                      />
                      {fieldState.error && (
                        <ErrorText>{fieldState.error.message}</ErrorText>
                      )}
                      {unitError && <ErrorText>{unitError}</ErrorText>}
                      {projectId &&
                        !unitsQuery.isLoading &&
                        !unitError &&
                        (unitsQuery.data?.length ?? 0) === 0 && (
                          <p className="text-xs text-muted-foreground">
                            Tidak ada unit tersedia di project ini.
                          </p>
                        )}
                    </div>
                  )}
                />
              )}

              <Controller
                control={form.control}
                name="leadId"
                render={({ field, fieldState }) => {
                  const selectedLead = leadsQuery.data?.find((lead) => lead.id === field.value);
                  const contact = [selectedLead?.email, selectedLead?.phone].filter(Boolean).join(" · ");
                  return (
                    <div className="space-y-2">
                      <LabelText htmlFor="reservation-lead">Nama pemesan</LabelText>
                      <SearchableSelect
                        id="reservation-lead"
                        value={field.value || undefined}
                        onChange={(leadId) => {
                          if (!leadId) return;
                          field.onChange(leadId);
                          void form.trigger("leadId");
                        }}
                        clearable={false}
                        invalid={!!fieldState.error}
                        placeholder={leadsQuery.isLoading ? "Memuat leads..." : "Cari dan pilih lead"}
                        searchPlaceholder="Cari nama, email, atau telepon..."
                        loading={leadsQuery.isLoading}
                        options={(leadsQuery.data ?? []).map((lead) => ({
                          value: lead.id,
                          label: [lead.name, lead.email, lead.phone].filter(Boolean).join(" · ") + (lead.isDeal ? " (Deal)" : ""),
                        }))}
                        disabled={leadsQuery.isLoading || !!leadError}
                        triggerClassName="h-9 text-sm"
                      />
                      {fieldState.error && <ErrorText>{fieldState.error.message}</ErrorText>}
                      {leadError && <ErrorText>{leadError}</ErrorText>}
                      {selectedLead && (
                        <p className="text-xs text-muted-foreground">{contact || "Email dan telepon belum diisi di data lead."}</p>
                      )}
                      {!leadsQuery.isLoading && !leadError && (leadsQuery.data?.length ?? 0) === 0 && (
                        <p className="text-xs text-muted-foreground">Belum ada lead aktif yang bisa dipilih.</p>
                      )}
                    </div>
                  );
                }}
              />

              <div className="space-y-2">
                <FormSelect
                  name="salesId"
                  label="Sales"
                  labelClassname="mb-2 block"
                  options={salesOptions}
                  placeholder="Cari dan pilih sales"
                  searchable
                  filterOptionsBySearch
                  portalInsideDialog
                  searchPlaceholder="Cari nama atau email..."
                  isLoading={usersLoading}
                  disabled={!usersLoading && salesOptions.length === 0}
                  className="w-full"
                />
                {form.formState.errors.salesId?.message && (
                  <ErrorText>{form.formState.errors.salesId.message}</ErrorText>
                )}
                {!usersLoading && salesOptions.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    Belum ada sales lain yang bisa dipilih.
                  </p>
                )}
              </div>

              <ReservationPriceInput />


              <div className="sm:col-span-2">
                <Controller
                  control={form.control}
                  name="notes"
                  render={({ field, fieldState }) => (
                    <div className="space-y-2">
                      <LabelText htmlFor="reservation-notes">
                        Catatan (opsional)
                      </LabelText>
                      <Textarea
                        id="reservation-notes"
                        rows={3}
                        placeholder="Catatan tambahan"
                        {...field}
                      />
                      {fieldState.error && (
                        <ErrorText>{fieldState.error.message}</ErrorText>
                      )}
                    </div>
                  )}
                />
              </div>
            </div>

              {mutationError && (
                <div
                  role="alert"
                  className="mt-4 rounded-md bg-destructive/10 px-3 py-2"
                >
                  <ErrorText>{mutationError}</ErrorText>
                </div>
              )}
            </div>

            <DialogFooter className="mx-0 mb-0 shrink-0 rounded-b-xl border-x-0 border-b-0 border-t px-6 py-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={createReservation.isPending}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={
                  createReservation.isPending ||
                  !projectId ||
                  unitsQuery.isLoading ||
                  unitsQuery.isError ||
                  !selectedUnitAvailable
                }
              >
                {createReservation.isPending
                  ? "Menyimpan..."
                  : "Simpan Reservasi"}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
