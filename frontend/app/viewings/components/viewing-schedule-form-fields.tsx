"use client";

import { FormInput } from "@/components/ui/form-input";
import FormSelect from "@/components/ui/form-select";
import { FormTextarea } from "@/components/ui/form-textarea";
import { useCustomers } from "@/hooks/use-customers";
import { useDealUnits } from "@/hooks/use-deals";
import { useAllProjects } from "@/hooks/use-projects";
import { useStatuses } from "@/hooks/use-statuses";
import { useUsers } from "@/hooks/use-users";
import { cn } from "@/lib/utils";
import type { ViewingFormData } from "@/schemas/viewing.schema";
import { Building2, CalendarClock, NotebookPen, UserRound, type LucideIcon } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { useFormContext } from "react-hook-form";
import { viewingFormStatusOptions } from "./viewing-form-statuses";
import { ViewingStatusOption } from "./viewing-status-option";

/** Gaya kartu section dan kontrol sama dengan form Add Lead. */
const CARD = "rounded-xl border border-[#D9E6FA] bg-white p-4 shadow-[0_2px_8px_rgba(44,95,180,0.04)]";
export const CONTROL = "border-[#C9D9F3]";
/** Input/dropdown satu baris: tinggi dan sudut sama agar sejajar dalam grid. */
export const FIELD = "h-9 rounded-lg border-[#C9D9F3]";
export const SEARCH = { searchable: true, filterOptionsBySearch: true, portalInsideDialog: true, searchPlaceholder: "Cari..." } as const;

export function Section({ title, icon: Icon, className, children }: { title: string; icon: LucideIcon; className?: string; children: ReactNode }) {
  return (
    <section className={cn(CARD, className)}>
      <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#142047]">
        <Icon className="size-4 text-[#0B63F6]" />
        {title}
      </h3>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </section>
  );
}

/**
 * Isi form jadwal Visit yang dipakai Tambah Visit, Edit Visit, dan jadwal visit dari Pipeline Lead.
 */
export function ViewingScheduleFormFields({
  lockedCustomerLabel,
  mode = "create",
}: {
  /** Bila diisi, customer tidak dapat diganti dari form ini (mis. dari Lead, atau member saat edit). */
  lockedCustomerLabel?: string;
  /** Saat edit, catatan diberi label "Hasil Survey". */
  mode?: "create" | "edit";
}) {
  const form = useFormContext<ViewingFormData>();
  const [customerSearch, setCustomerSearch] = useState("");
  const { customers: customerResponse, isLoading: isCustomersLoading } = useCustomers();
  const { users, isLoading: isUsersLoading } = useUsers();
  const { data: projectList, isLoading: isProjectsLoading } = useAllProjects({ isActive: true });
  const { statuses: viewingStatuses, isLoading: isStatusesLoading } = useStatuses({ additionalParams: { type: "viewing" } });
  const projectId = form.watch("projectId");
  const { data: units = [], isLoading: isUnitsLoading } = useDealUnits(projectId);

  const customerOptions = useMemo(() => {
    const query = customerSearch.trim().toLocaleLowerCase("id-ID");
    return (customerResponse?.data ?? [])
      .filter((customer) => !query || `${customer.firstName} ${customer.lastName ?? ""} ${customer.phoneNumber ?? ""}`.toLocaleLowerCase("id-ID").includes(query))
      .map((customer) => ({ value: customer.id, label: `${customer.firstName} ${customer.lastName || ""}`.trim() }));
  }, [customerResponse?.data, customerSearch]);
  const projectOptions = useMemo(
    () => (projectList?.data ?? []).map((project) => ({ value: project.id, label: project.name })),
    [projectList],
  );
  const salesOptions = useMemo(() => users.map((user) => ({ value: user.id, label: user.name || user.email })), [users]);
  const statusOptions = useMemo(() => viewingFormStatusOptions(viewingStatuses), [viewingStatuses]);
  const unitOptions = useMemo(
    () => units.map((unit) => ({ value: unit.id, label: `${unit.code} (${unit.variant.name}) - ${unit.typeVariant.name}` })),
    [units],
  );

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Section title="Customer & PIC" icon={UserRound}>
        {lockedCustomerLabel ? (
          <FormInput name="customerId" label="Nama Customer" required readOnly value={lockedCustomerLabel} className={cn(FIELD, "cursor-default bg-[#F8FAFF]")} />
        ) : (
          <FormSelect
            name="customerId"
            label="Nama Customer"
            required
            placeholder={isCustomersLoading ? "Memuat customer..." : "Pilih customer"}
            options={customerOptions}
            className={FIELD}
            {...SEARCH}
            searchValue={customerSearch}
            searchPlaceholder="Cari nama atau nomor HP..."
            onSearchChange={setCustomerSearch}
            isLoading={isCustomersLoading}
          />
        )}
        <FormSelect
          name="actorId"
          label="PIC Visit"
          placeholder={isUsersLoading ? "Memuat sales..." : "Pilih sales"}
          options={salesOptions}
          isLoading={isUsersLoading}
          className={FIELD}
          {...SEARCH}
        />
      </Section>

      <Section title="Unit yang Dikunjungi" icon={Building2}>
        <FormSelect
          name="projectId"
          label="Proyek"
          required
          placeholder={isProjectsLoading ? "Memuat proyek..." : projectOptions.length ? "Pilih proyek" : "Belum ada proyek aktif"}
          options={projectOptions}
          isLoading={isProjectsLoading}
          disabled={!isProjectsLoading && projectOptions.length === 0}
          onValueChange={() => form.setValue("unitId", "")}
          className={FIELD}
          {...SEARCH}
        />
        <FormSelect
          name="unitId"
          label="Unit"
          required
          placeholder={!projectId ? "Pilih proyek dahulu" : isUnitsLoading ? "Memuat unit..." : unitOptions.length ? "Pilih unit" : "Proyek belum memiliki unit"}
          options={unitOptions}
          isLoading={!!projectId && isUnitsLoading}
          disabled={!projectId || isUnitsLoading || unitOptions.length === 0}
          className={FIELD}
          {...SEARCH}
        />
      </Section>

      <Section title="Jadwal Visit" icon={CalendarClock} className="lg:col-span-2">
        <div className="grid gap-3 sm:col-span-2 sm:grid-cols-3">
          <FormInput name="visitDate" label="Tanggal Visit" required type="date" className={FIELD} />
          <FormInput name="visitTime" label="Jam Visit" required type="time" className={FIELD} />
          <FormSelect
            name="statusId"
            label="Status"
            placeholder={isStatusesLoading ? "Memuat status..." : statusOptions.length ? "Pilih status visit" : "Belum ada status visit"}
            options={statusOptions}
            isLoading={isStatusesLoading}
            disabled={!isStatusesLoading && statusOptions.length === 0}
            renderOption={(option, selected) => <ViewingStatusOption option={option} selected={selected} />}
            className={FIELD}
            {...SEARCH}
          />
        </div>
      </Section>

      <Section title={mode === "edit" ? "Hasil Survey" : "Catatan"} icon={NotebookPen} className="lg:col-span-2">
        <div className="sm:col-span-2">
          <FormTextarea
            name="notes"
            label={mode === "edit" ? "Hasil Survey" : "Catatan"}
            placeholder={mode === "edit" ? "Tulis ringkasan hasil survey..." : "Tulis ringkasan rencana survey..."}
            rows={3}
            className={CONTROL}
          />
        </div>
      </Section>
    </div>
  );
}
