"use client";

import { FormInput } from "@/components/ui/form-input";
import FormSelect from "@/components/ui/form-select";
import { FormTextarea } from "@/components/ui/form-textarea";
import { useCustomers } from "@/hooks/use-customers";
import { useDealUnits } from "@/hooks/use-deals";
import { useProjects } from "@/hooks/use-projects";
import { useStatuses } from "@/hooks/use-statuses";
import { useUsers } from "@/hooks/use-users";
import { useMemo, useState } from "react";
import { useFormContext } from "react-hook-form";
import type { ViewingFormData } from "@/schemas/viewing.schema";
import { ViewingStatusOption } from "./viewing-status-option";
import { viewingFormStatusOptions } from "./viewing-form-statuses";

const DURATION_PRESETS = [30, 45, 60, 90, 120, 180];

/** Bidang yang dipakai bersama oleh dialog Tambah Jadwal Visit, termasuk dari pipeline Lead. */
export function ViewingScheduleFormFields({
  lockedCustomerLabel,
}: {
  /** Bila diisi, customer berasal dari Lead dan tidak dapat diganti dari dialog ini. */
  lockedCustomerLabel?: string;
}) {
  const form = useFormContext<ViewingFormData>();
  const [customerSearch, setCustomerSearch] = useState("");
  const { customers: customerResponse, isLoading: isCustomersLoading } = useCustomers();
  const { users } = useUsers();
  const { data: projectList, isLoading: isProjectsLoading } = useProjects({ page: 1, limit: 100, isActive: true });
  const { statuses: viewingStatuses } = useStatuses({ additionalParams: { type: "viewing" } });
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
  const salesOptions = useMemo(
    () => users.map((user) => ({ value: user.id, label: user.name || user.email })),
    [users],
  );
  const statusOptions = useMemo(() => viewingFormStatusOptions(viewingStatuses), [viewingStatuses]);
  const unitOptions = useMemo(
    () => units.map((unit) => ({ value: unit.id, label: `${unit.code} (${unit.variant.name}) - ${unit.typeVariant.name}` })),
    [units],
  );

  return (
    <div className="grid min-h-0 flex-1 grid-cols-2 gap-4 overflow-y-auto px-6 py-4">
      {lockedCustomerLabel ? (
        <div className="col-span-1">
          <FormInput
            name="customerId"
            label="Nama Customer"
            required
            readOnly
            value={lockedCustomerLabel}
            className="cursor-default"
          />
        </div>
      ) : (
        <FormSelect
          name="customerId"
          label="Nama Customer"
          required
          placeholder="Pilih customer"
          options={customerOptions}
          className="col-span-2"
          searchable
          filterOptionsBySearch
          portalInsideDialog
          searchValue={customerSearch}
          searchPlaceholder="Cari nama atau nomor HP customer..."
          onSearchChange={setCustomerSearch}
          isLoading={isCustomersLoading}
        />
      )}
      <FormSelect
        name="projectId"
        label="Proyek"
        required
        placeholder="Pilih proyek"
        options={projectOptions}
        className="col-span-1"
        searchable
        filterOptionsBySearch
        portalInsideDialog
        disabled={isProjectsLoading || projectOptions.length === 0}
        onValueChange={() => form.setValue("unitId", "")}
      />
      <FormSelect
        name="unitId"
        label="Unit"
        required
        placeholder={projectId ? "Pilih unit" : "Pilih proyek terlebih dahulu"}
        options={unitOptions}
        className="col-span-1"
        searchable
        filterOptionsBySearch
        portalInsideDialog
        disabled={!projectId || isUnitsLoading}
        isLoading={isUnitsLoading}
      />
      <FormSelect name="actorId" label="PIC Visit" placeholder="Pilih sales" options={salesOptions} className="col-span-1" searchable filterOptionsBySearch portalInsideDialog />
      <FormInput name="visitDate" label="Tanggal Visit" required type="date" className="col-span-1" />
      <FormInput name="visitTime" label="Jam Visit" required type="time" className="col-span-1" />
      <FormSelect
        name="durationMinutes"
        label="Durasi"
        required
        placeholder="Pilih durasi"
        options={DURATION_PRESETS.map((minutes) => ({ value: String(minutes), label: `${minutes} menit` }))}
        className="col-span-1"
      />
      <FormSelect
        name="statusId"
        label="Status"
        placeholder="Pilih status visit"
        options={statusOptions}
        className="col-span-1"
        disabled={statusOptions.length === 0}
        renderOption={(option, selected) => <ViewingStatusOption option={option} selected={selected} />}
      />
      <div className="col-span-2">
        <FormTextarea name="notes" label="Catatan" placeholder="Tulis ringkasan rencana survey..." rows={4} />
      </div>
    </div>
  );
}
