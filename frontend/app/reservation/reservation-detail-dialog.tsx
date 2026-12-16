"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useEffect } from "react";
import { Controller, FormProvider, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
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
import { Input } from "@/components/ui/input";
import FormSelect from "@/components/ui/form-select";
import { LabelText } from "@/components/ui/label-text";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Textarea } from "@/components/ui/textarea";
import type {
  AvailableReservationUnit,
  Reservation,
  ReservationStatusCode,
} from "@/components/reservation/reservation-types";
import {
  reservationErrorMessage,
  useAvailableReservationUnits,
  useReservationDetail,
  useReservationLeadOptions,
  useUpdateReservation,
} from "@/hooks/use-reservations";
import { errorMessage, useAllProjects } from "@/hooks/use-projects";
import { useUsers } from "@/hooks/use-users";
import { leadSelectOption, renderLeadOption } from "./lead-option";
import { ReservationPriceInput } from "./reservation-price-input";

const schema = z.object({
  projectId: z.string().min(1, "Pilih project."),
  unitId: z.string().min(1, "Pilih unit yang tersedia."),
  leadId: z.string().min(1, "Pilih pemesan dari data leads."),
  salesId: z.string().min(1, "Pilih sales."),
  price: z
    .string()
    .regex(/^\d+$/, "Harga wajib berupa angka bulat.")
    .refine(
      (value) => Number.isSafeInteger(Number(value)),
      "Harga terlalu besar.",
    ),
  status: z.enum([
    "ACTIVE",
    "PAYMENT_PENDING",
    "EXPIRED",
    "CANCELLED",
    "COMPLETED",
  ]),
  notes: z.string().max(10000),
  /** YYYY-MM-DD (zona Jakarta); kosong = tanpa batas waktu. */
  expiresAt: z.string(),
});

const jakartaDay = (value: Date | string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(value));
/** Akhir hari pada zona Jakarta agar reservasi berlaku sepanjang tanggal yang dipilih. */
const endOfJakartaDay = (day: string) => `${day}T23:59:59+07:00`;
const isActiveStatus = (status: string) => status === "ACTIVE" || status === "PAYMENT_PENDING";
type FormData = z.infer<typeof schema>;

const statusLabels: Record<ReservationStatusCode, string> = {
  ACTIVE: "Aktif",
  PAYMENT_PENDING: "Menunggu Pembayaran",
  EXPIRED: "Kedaluwarsa",
  CANCELLED: "Dibatalkan",
  COMPLETED: "Selesai",
};
const statuses = Object.keys(statusLabels) as ReservationStatusCode[];
const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});
const date = (value: string | null) =>
  value
    ? new Date(value).toLocaleString("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";

function Field({
  label,
  value,
}: { label: string; value: string | number | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium">{value || "—"}</dd>
    </div>
  );
}

function Details({ reservation }: { reservation: Reservation }) {
  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      <Field label="Nomor reservasi" value={reservation.refCode} />
      <Field label="Unit" value={reservation.unit} />
      <Field label="Project" value={reservation.project} />
      <Field
        label="Lokasi"
        value={reservation.hierarchy.map((item) => item.name).join(" / ")}
      />
      <Field label="Pemesan" value={reservation.customer} />
      <Field label="Email" value={reservation.customerEmail} />
      <Field label="Telepon" value={reservation.customerPhone} />
      <Field label="Sales" value={reservation.sales.name} />
      <Field
        label="Tanggal reservasi"
        value={date(reservation.reservationDate)}
      />
      <Field label="Kedaluwarsa" value={date(reservation.expiresAt)} />
      <Field label="Harga unit" value={rupiah.format(reservation.price)} />
      <Field label="Status" value={reservation.status} />
      <div className="sm:col-span-2">
        <Field label="Catatan" value={reservation.notes} />
      </div>
    </dl>
  );
}

export function ReservationDetailDialog({
  id,
  mode,
  onClose,
  onModeChange,
}: {
  id: string | null;
  mode: "detail" | "edit";
  onClose: () => void;
  onModeChange: (mode: "detail" | "edit") => void;
}) {
  const detail = useReservationDetail(id);
  const { users, isLoading: usersLoading } = useUsers();
  const projectsQuery = useAllProjects({ isActive: true });
  const update = useUpdateReservation();
  const leadsQuery = useReservationLeadOptions(!!id && mode === "edit");
  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      projectId: "",
      unitId: "",
      leadId: "",
      salesId: "",
      price: "",
      status: "ACTIVE",
      notes: "",
      expiresAt: "",
    },
  });
  const projectId = useWatch({ control: form.control, name: "projectId" });
  const unitsQuery = useAvailableReservationUnits(projectId || undefined);
  const reservation = detail.data;
  const canChangeUnit =
    reservation?.statusCode === "ACTIVE" ||
    reservation?.statusCode === "PAYMENT_PENDING";
  const selectedStatus = useWatch({ control: form.control, name: "status" });
  // Reservasi kedaluwarsa/dibatalkan yang diaktifkan lagi wajib diberi tanggal kedaluwarsa baru.
  const reactivating = !!reservation && !isActiveStatus(reservation.statusCode) && isActiveStatus(selectedStatus);
  const showExpiry = isActiveStatus(selectedStatus);
  const today = jakartaDay(new Date());
  const reset = form.reset;
  const isDirty = form.formState.isDirty;

  useEffect(() => {
    if (!reservation || !id) return;
    if (mode === "edit" && isDirty) return;
    reset({
      projectId: reservation.projectId,
      unitId: reservation.unitId,
      leadId: reservation.leadId ?? "",
      salesId: reservation.sales.id,
      price: String(reservation.price),
      status: reservation.statusCode,
      notes: reservation.notes ?? "",
      expiresAt: reservation.expiresAt ? jakartaDay(reservation.expiresAt) : "",
    });
  }, [id, mode, isDirty, reservation, reset]);

  const salesOptions = users.map((sales) => ({
    value: sales.id,
    label: `${sales.name || sales.email} · ${sales.email}`,
  }));
  if (
    reservation &&
    !salesOptions.some((sales) => sales.value === reservation.sales.id)
  ) {
    salesOptions.unshift({
      value: reservation.sales.id,
      label: reservation.sales.name,
    });
  }

  const leadOptions = (leadsQuery.data ?? []).map((lead) => ({
    ...leadSelectOption(lead),
    contact: [lead.email, lead.phone].filter(Boolean).join(" · "),
  }));
  const dealLeadIds = new Set((leadsQuery.data ?? []).filter((lead) => lead.isDeal).map((lead) => lead.id));
  if (reservation?.leadId && !leadOptions.some((lead) => lead.value === reservation.leadId)) {
    // Lead saat ini tetap bisa dipertahankan walau sudah tidak ada di daftar pilihan (diarsip atau milik sales lain).
    const contact = [reservation.customerEmail, reservation.customerPhone].filter(Boolean).join(" · ");
    leadOptions.unshift({
      ...leadSelectOption({ id: reservation.leadId, name: reservation.customer, email: reservation.customerEmail, phone: reservation.customerPhone }),
      contact,
    });
  }
  const selectedLeadId = useWatch({ control: form.control, name: "leadId" });
  const selectedLead = leadOptions.find((lead) => lead.value === selectedLeadId);
  const leadError = leadsQuery.isError ? errorMessage(leadsQuery.error, "Gagal memuat data leads.") : undefined;

  const projectOptions = projectsQuery.data?.data ?? [];
  const hasCurrentProject = projectOptions.some(
    (project) => project.id === reservation?.projectId,
  );
  const unitOptions: AvailableReservationUnit[] = [...(unitsQuery.data ?? [])];
  if (
    reservation &&
    projectId === reservation.projectId &&
    !unitOptions.some((unit) => unit.id === reservation.unitId)
  ) {
    unitOptions.unshift({
      id: reservation.unitId,
      code: reservation.unit,
      status: "RESERVED",
      variant: { id: "", name: "", currentPrice: reservation.price },
      typeVariant: {
        id: "",
        name: "",
        basePrice: reservation.price,
        currentPrice: reservation.price,
      },
      category: {
        id: reservation.blockId,
        name: reservation.block,
        type: "BLOCK",
        path: reservation.hierarchy.map((item) => item.name).join(" > "),
      },
    });
  }

  const handleProjectChange = (
    projectId: string,
    onChange: (value: string) => void,
  ) => {
    onChange(projectId);
    form.setValue("unitId", "", { shouldDirty: true });
    form.setValue("price", "", { shouldDirty: true });
    form.clearErrors(["projectId", "unitId", "price"]);
    void form.trigger("projectId");
  };

  const submit = form.handleSubmit(async (values) => {
    if (!id) return;
    if (showExpiry && values.expiresAt && values.expiresAt < today) {
      form.setError("expiresAt", { message: "Tanggal kedaluwarsa tidak boleh sebelum hari ini." });
      return;
    }
    if (reactivating && !values.expiresAt) {
      form.setError("expiresAt", { message: "Isi tanggal kedaluwarsa baru untuk mengaktifkan kembali reservasi." });
      return;
    }
    const savedExpiry = reservation?.expiresAt ? jakartaDay(reservation.expiresAt) : "";
    const expiryChanged = showExpiry && (reactivating || values.expiresAt !== savedExpiry);
    try {
      await update.mutateAsync({
        id,
        payload: {
          unitId: values.unitId,
          leadId: values.leadId,
          salesId: values.salesId,
          price: Number(values.price),
          status: values.status,
          notes: values.notes.trim() || null,
          ...(expiryChanged ? { expiresAt: values.expiresAt ? endOfJakartaDay(values.expiresAt) : null } : {}),
        },
      });
      onModeChange("detail");
    } catch {
      // Mutation error is shown below and in a toast.
    }
  });

  return (
    <Dialog
      open={!!id}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="shrink-0 border-b px-6 py-4">
          <DialogTitle>
            {mode === "edit" && !reservation?.fromDeal ? "Ubah Reservasi" : "Detail Reservasi"}
          </DialogTitle>
          <DialogDescription>
            {reservation?.refCode ?? "Memuat data reservasi..."}
          </DialogDescription>
        </DialogHeader>
        {detail.isLoading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Memuat detail reservasi...
          </p>
        ) : detail.isError ? (
          <div role="alert">
            <ErrorText>{reservationErrorMessage(detail.error)}</ErrorText>
            <Button
              type="button"
              variant="outline"
              onClick={() => detail.refetch()}
            >
              Coba lagi
            </Button>
          </div>
        ) : !reservation ? (
          <p className="py-8 text-center text-sm">Reservasi tidak ditemukan.</p>
        ) : mode === "detail" || reservation.fromDeal ? (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
              {reservation.fromDeal && (
                <p className="mb-4 rounded-lg border border-brand-300 bg-primary-surface px-3 py-2 text-sm text-brand-700">
                  Reservasi ini dibuat otomatis dari Deal. Unit, harga, dan statusnya mengikuti Deal, jadi perubahan dilakukan dari halaman Deal.
                </p>
              )}
              <Details reservation={reservation} />
            </div>
            <DialogFooter className="mx-0 mb-0 shrink-0 rounded-b-xl border-x-0 border-b-0 border-t px-6 py-4">
              <Button type="button" variant="outline" onClick={onClose}>
                Tutup
              </Button>
              {reservation.fromDeal && reservation.leadId ? (
                <Button asChild>
                  <Link href={`/deals/${reservation.leadId}`}>Buka Deal</Link>
                </Button>
              ) : (
                <Button type="button" onClick={() => onModeChange("edit")}>
                  Ubah Reservasi
                </Button>
              )}
            </DialogFooter>
          </>
        ) : (
          <FormProvider {...form}>
            <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
                <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <LabelText htmlFor="edit-reservation-project">
                    Project
                  </LabelText>
                  <Controller
                    control={form.control}
                    name="projectId"
                    render={({ field, fieldState }) => (
                      <>
                        <SearchableSelect
                          id="edit-reservation-project"
                          value={field.value || undefined}
                          onChange={(value) =>
                            value && handleProjectChange(value, field.onChange)
                          }
                          clearable={false}
                          invalid={!!fieldState.error}
                          placeholder="Pilih project"
                          searchPlaceholder="Cari project..."
                          loading={projectsQuery.isLoading}
                          options={[
                            ...(!hasCurrentProject
                              ? [{ value: reservation.projectId, label: reservation.project }]
                              : []),
                            ...projectOptions.map((project) => ({
                              value: project.id,
                              label: project.name,
                            })),
                          ]}
                          disabled={!canChangeUnit || projectsQuery.isLoading}
                          triggerClassName="h-9 text-sm"
                        />
                        {fieldState.error && (
                          <ErrorText>{fieldState.error.message}</ErrorText>
                        )}
                      </>
                    )}
                  />
                  {projectsQuery.isError && (
                    <ErrorText>
                      {errorMessage(projectsQuery.error, "Gagal memuat project.")}
                    </ErrorText>
                  )}
                </div>
                <div className="space-y-2">
                  <LabelText htmlFor="edit-reservation-unit">
                    Unit tersedia
                  </LabelText>
                  <Controller
                    control={form.control}
                    name="unitId"
                    render={({ field, fieldState }) => (
                      <>
                        <SearchableSelect
                          id="edit-reservation-unit"
                          value={field.value || undefined}
                          onChange={(unitId) => {
                            if (!unitId) return;
                            field.onChange(unitId);
                            form.clearErrors("unitId");
                            void form.trigger("unitId");
                            const unit = unitOptions.find(
                              (option) => option.id === unitId,
                            );
                            if (unit) {
                              form.setValue(
                                "price",
                                String(unit.variant.currentPrice),
                                { shouldDirty: true, shouldValidate: true },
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
                          options={unitOptions.map((unit) => ({
                            value: unit.id,
                            label: `${unit.code} · ${unit.category.path || unit.category.name}`,
                          }))}
                          disabled={
                            !canChangeUnit ||
                            !projectId ||
                            unitsQuery.isLoading ||
                            unitsQuery.isError
                          }
                          triggerClassName="h-9 text-sm"
                        />
                        {fieldState.error && (
                          <ErrorText>{fieldState.error.message}</ErrorText>
                        )}
                        {unitsQuery.isError && (
                          <ErrorText>
                            {errorMessage(
                              unitsQuery.error,
                              "Gagal memuat unit tersedia.",
                            )}
                          </ErrorText>
                        )}
                        {!unitsQuery.isLoading &&
                          !unitsQuery.isError &&
                          projectId &&
                          unitOptions.length === 0 && (
                            <p className="text-xs text-muted-foreground">
                              Tidak ada unit tersedia di project ini.
                            </p>
                          )}
                      </>
                    )}
                  />
                </div>
                {!canChangeUnit && (
                  <p className="sm:col-span-2 text-xs text-muted-foreground">
                    Project dan unit hanya dapat diubah pada reservasi aktif.
                  </p>
                )}
                <div className="space-y-1.5">
                  <FormSelect
                    name="leadId"
                    label="Nama pemesan"
                    labelClassname="mb-2 block"
                    options={leadOptions.map(({ value, label }) => ({ value, label }))}
                    renderOption={renderLeadOption(dealLeadIds)}
                    placeholder={leadsQuery.isLoading ? "Memuat leads..." : "Cari dan pilih lead"}
                    searchable
                    filterOptionsBySearch
                    portalInsideDialog
                    listClassName="max-h-40"
                    searchPlaceholder="Cari nama, email, atau telepon..."
                    isLoading={leadsQuery.isLoading}
                    disabled={!!leadError}
                    className="w-full"
                  />
                  {leadError && <ErrorText>{leadError}</ErrorText>}
                  {selectedLead ? (
                    <p className="text-xs text-muted-foreground">{selectedLead.contact || "Email dan telepon belum diisi di data lead."}</p>
                  ) : (
                    !reservation.leadId && (
                      <p className="text-xs text-muted-foreground">
                        Reservasi ini belum terhubung ke lead (pemesan tersimpan: {reservation.customer}). Pilih lead pemesan.
                      </p>
                    )
                  )}
                </div>
                <div className="space-y-2">
                  <FormSelect
                    name="salesId"
                    label="Sales"
                    labelClassname="mb-2 block"
                    options={salesOptions}
                    searchable
                    filterOptionsBySearch
                    portalInsideDialog
                    listClassName="max-h-40"
                    searchPlaceholder="Cari nama atau email..."
                    placeholder="Pilih sales"
                    isLoading={usersLoading}
                    className="w-full"
                  />
                  {form.formState.errors.salesId && (
                    <ErrorText>
                      {form.formState.errors.salesId.message}
                    </ErrorText>
                  )}
                </div>
                <ReservationPriceInput />
                <Controller
                  control={form.control}
                  name="status"
                  render={({ field, fieldState }) => (
                    <div className="space-y-2">
                      <LabelText htmlFor="edit-reservation-status">
                        Status
                      </LabelText>
                      <SearchableSelect
                        id="edit-reservation-status"
                        value={field.value}
                        onChange={(value) => value && field.onChange(value)}
                        clearable={false}
                        invalid={!!fieldState.error}
                        placeholder="Pilih status"
                        searchPlaceholder="Cari status..."
                        options={statuses
                          .filter(
                            (status) =>
                              reservation.statusCode === "ACTIVE" ||
                              reservation.statusCode === "PAYMENT_PENDING" ||
                              status !== "COMPLETED",
                          )
                          .map((status) => ({ value: status, label: statusLabels[status] }))}
                        disabled={reservation.statusCode === "COMPLETED"}
                        triggerClassName="h-9 text-sm"
                      />
                      {fieldState.error && (
                        <ErrorText>{fieldState.error.message}</ErrorText>
                      )}
                    </div>
                  )}
                />
                {showExpiry && (
                  <Controller
                    control={form.control}
                    name="expiresAt"
                    render={({ field, fieldState }) => (
                      <div className="space-y-2">
                        <LabelText htmlFor="edit-reservation-expires">
                          Tanggal kedaluwarsa{reactivating ? "" : " (opsional)"}
                        </LabelText>
                        <Input
                          id="edit-reservation-expires"
                          type="date"
                          min={today}
                          aria-invalid={!!fieldState.error}
                          className="h-9 text-sm"
                          {...field}
                        />
                        {fieldState.error ? (
                          <ErrorText>{fieldState.error.message}</ErrorText>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            {reactivating
                              ? "Wajib diisi saat mengaktifkan kembali reservasi."
                              : "Kosongkan bila reservasi tidak memiliki batas waktu."}
                          </p>
                        )}
                      </div>
                    )}
                  />
                )}
                <div className="sm:col-span-2">
                  <Controller
                    control={form.control}
                    name="notes"
                    render={({ field, fieldState }) => (
                      <div className="space-y-2">
                        <LabelText htmlFor="edit-reservation-notes">
                          Catatan
                        </LabelText>
                        <Textarea
                          id="edit-reservation-notes"
                          rows={3}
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
                {update.isError && (
                  <div role="alert" className="mt-4">
                    <ErrorText>{reservationErrorMessage(update.error)}</ErrorText>
                  </div>
                )}
              </div>
              <DialogFooter className="mx-0 mb-0 shrink-0 rounded-b-xl border-x-0 border-b-0 border-t px-6 py-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onModeChange("detail")}
                  disabled={update.isPending}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  disabled={update.isPending || usersLoading}
                >
                  {update.isPending ? "Menyimpan..." : "Simpan Perubahan"}
                </Button>
              </DialogFooter>
            </form>
          </FormProvider>
        )}
      </DialogContent>
    </Dialog>
  );
}
