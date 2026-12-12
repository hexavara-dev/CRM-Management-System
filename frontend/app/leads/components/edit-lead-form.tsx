"use client";

import {
  SECTION_GRID,
  fieldGrid,
  groupBySection,
  isFullRowField,
  isWideSection,
  sectionSpan,
} from "@/app/crm-configuration/form-template/form-preview";
import { LEAD_LABEL_ICONS } from "@/app/crm-configuration/leads-label/label-icons";
import {
  CARD,
  CancelButton,
  FormFrame,
  HelpText,
  LeadFormControl,
  LoadingState,
  buildSchema,
  dataFields,
  isEmpty,
} from "@/app/leads/components/add-lead-form";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import type { FormField } from "@/hooks/use-form-templates";
import { useLeadForm } from "@/hooks/use-lead-form";
import { useLeads } from "@/hooks/use-leads";
import { errorMessage } from "@/hooks/use-projects";
import { cn } from "@/lib/utils";
import type { Lead } from "@/types/lead";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Layers, Loader2, Save } from "lucide-react";
import { useMemo } from "react";
import { FormProvider, useForm } from "react-hook-form";

type Values = Record<string, unknown>;
type DataField = FormField & { key: string };

/** Field sistem yang selalu ada di form (sama dengan backend saat membaca versi lama). */
const ALWAYS_FIELDS: Record<string, Pick<FormField, "label" | "type" | "required">> = {
  name: { label: "Nama Lengkap", type: "TEXT", required: true },
  phone: { label: "Nomor HP", type: "PHONE", required: true },
  email: { label: "Email", type: "EMAIL", required: false },
  lead_source: { label: "Sumber Lead", type: "LEAD_SOURCE", required: true },
  assigned_sales: { label: "Assigned Sales", type: "USER", required: false },
};

const standardField = (key: string): FormField => ({
  key,
  ...ALWAYS_FIELDS[key],
  placeholder: null,
  helpText: null,
  options: null,
  standard: true,
});

/** Susunan field edit: versi template Lead; fase tidak diubah dari form ini. */
function editFields(stored: FormField[]) {
  const missing = (keys: string[]) => keys.filter((key) => !stored.some((field) => field.key === key)).map(standardField);
  return [...missing(["name", "phone", "email"]), ...stored, ...missing(["lead_source", "assigned_sales"])].filter(
    (field) => field.type !== "STAGE",
  );
}

const text = (value: unknown) => (value === null || value === undefined ? "" : String(value));

/** Nilai awal dari data Lead: field sistem dari kolom Lead/Customer, custom field dari customValues. */
function initialValues(fields: FormField[], lead: Lead): Values {
  const customer = lead.customer;
  const system: Values = {
    name: `${customer.firstName ?? ""} ${customer.lastName ?? ""}`.trim(),
    phone: text(customer.phoneNumber),
    email: text(customer.email),
    customer_gender: text(customer.gender),
    customer_age: text(customer.age),
    customer_address: text(customer.location),
    interest_projects: text(lead.projectId),
    interest_types: text(lead.productVariantId),
    lead_budget: text(lead.budget),
    lead_notes: text(lead.needsNotes),
    lead_source: text(lead.source?.id),
    lead_campaign: text(lead.campaignId),
    assigned_sales: text(lead.assignedUser?.id),
    lead_temperature: (lead.labels ?? []).map((label) => label.id),
  };
  const custom = lead.customValues ?? {};
  return Object.fromEntries(
    dataFields(fields).map((field) => {
      if (field.standard) return [field.key, system[field.key] ?? ""];
      const value = custom[field.key];
      if (field.type === "MULTISELECT") return [field.key, Array.isArray(value) ? value : []];
      return [field.key, text(value)];
    }),
  );
}

/** Kolom update Lead untuk setiap field sistem. */
const SYSTEM_COLUMNS: Record<string, string> = {
  phone: "phone",
  email: "email",
  customer_gender: "gender",
  customer_address: "location",
  interest_projects: "projectId",
  interest_types: "productVariantId",
  lead_notes: "needsNotes",
  lead_source: "sourceId",
  lead_campaign: "campaignId",
};

/** Field yang dikelola Deal setelah Lead dikonversi; backend menolak perubahannya dari Edit Lead. */
const DEAL_MANAGED_FIELDS = ["lead_source", "assigned_sales"];

/** Isian form menjadi payload PUT /api/lead/:id; hanya field yang ada di template yang dikirim. */
function toUpdate(fields: DataField[], values: Values, isOwner: boolean, locked: ReadonlySet<string>) {
  const payload: Values = {};
  const customValues: Values = {};
  let hasCustom = false;
  for (const field of fields) {
    if (locked.has(field.key)) continue;
    const value = values[field.key];
    if (!field.standard) {
      hasCustom = true;
      if (isEmpty(value)) continue;
      if (field.type === "NUMBER" || field.type === "CURRENCY") customValues[field.key] = Number(value);
      else if (field.type === "BOOLEAN") customValues[field.key] = value === "true";
      else if (Array.isArray(value)) customValues[field.key] = value;
      else customValues[field.key] = String(value).trim();
      continue;
    }
    switch (field.key) {
      case "name":
        // Form template menyimpan nama lengkap di firstName.
        payload.firstName = String(value ?? "").trim();
        payload.lastName = "";
        break;
      case "customer_age":
        if (!isEmpty(value)) payload.age = Number(value);
        break;
      case "lead_budget":
        if (!isEmpty(value)) payload.budget = Number(value);
        break;
      case "lead_temperature":
        payload.labelIds = Array.isArray(value) ? value : [];
        break;
      case "assigned_sales":
        // Server selalu mempertahankan sales Lead milik non-owner.
        if (isOwner && !isEmpty(value)) payload.assignedUserId = String(value);
        break;
      default: {
        const column = SYSTEM_COLUMNS[field.key];
        // String kosong melepas relasi / mengosongkan kolom.
        if (column) payload[column] = String(value ?? "").trim();
      }
    }
  }
  if (hasCustom) payload.customValues = customValues;
  return payload;
}

function EditFields({ lead, stored, onDone }: { lead: Lead; stored: FormField[]; onDone: () => void }) {
  const { user } = useAuth();
  const isOwner = user?.role === "owner";
  const { updateLead, isUpdating } = useLeads();
  const fields = useMemo(() => editFields(stored), [stored]);
  const schema = useMemo(() => buildSchema(fields), [fields]);
  const methods = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initialValues(fields, lead) });
  const groups = groupBySection(fields).filter((group) => group.fields.length > 0);
  // Lead yang sudah menjadi Deal: Sumber & Sales milik data Deal, diubah lewat Edit Deal.
  const locked = useMemo<ReadonlySet<string>>(() => new Set(lead.isDeal ? DEAL_MANAGED_FIELDS : []), [lead.isDeal]);

  const onSubmit = async (values: Values) => {
    try {
      await updateLead({ id: lead.id, data: toUpdate(dataFields(fields), values, isOwner, locked) });
      onDone();
    } catch {
      // Mutation sudah menampilkan toast; form tetap terbuka.
    }
  };

  return (
    <FormProvider {...methods}>
      <form onSubmit={methods.handleSubmit(onSubmit)} noValidate className="flex h-full min-h-0 flex-col overflow-hidden">
        <FormFrame
          footer={
            <>
              <p className="mr-auto text-xs text-[#667085]">Fase Lead diubah melalui panel Ubah Fase atau Pipeline.</p>
              <CancelButton onClick={onDone} />
              <Button type="submit" className="bg-[#0B63F6] px-5 hover:bg-[#0755D6]" disabled={isUpdating}>
                {isUpdating ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                Save Changes
              </Button>
            </>
          }
        >
          <div className={SECTION_GRID}>
            {groups.map((group, index) => {
              const wide = isWideSection(group.fields.length);
              const Icon = (group.section?.icon && LEAD_LABEL_ICONS[group.section.icon]) || Layers;
              return (
                <section key={group.section?.key ?? `group-${index}`} className={cn(CARD, sectionSpan(wide))}>
                  {group.section && (
                    <div className="mb-3">
                      <h3 className="flex items-center gap-2 text-sm font-bold text-[#142047]">
                        <Icon className="size-4 text-[#0B63F6]" />
                        {group.section.label}
                      </h3>
                      {group.section.helpText && <p className="mt-0.5 text-xs text-[#667085]">{group.section.helpText}</p>}
                    </div>
                  )}
                  <div className={cn("grid gap-3", fieldGrid(wide))}>
                    {dataFields(group.fields).map((field) => (
                      <div key={field.key} className={cn("min-w-0", isFullRowField(field) && "col-span-full")}>
                        <LeadFormControl field={field} isOwner={isOwner} locked={locked.has(field.key)} />
                        {locked.has(field.key) ? (
                          <p className="mt-1 text-xs text-[#667085]">Dikelola dari Deal. Ubah melalui Edit Deal.</p>
                        ) : (
                          field.type !== "LEAD_LABEL" && <HelpText field={field} />
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </FormFrame>
      </form>
    </FormProvider>
  );
}

/**
 * Isi dialog Edit Lead: memakai versi template saat Lead dibuat,
 * atau template default untuk Lead lama yang belum memiliki versi template.
 */
export function EditLeadForm({ lead, onDone }: { lead: Lead; onDone: () => void }) {
  const stored = lead.formTemplateVersion?.fields;
  const defaultForm = useLeadForm(!stored);

  if (stored) return <EditFields lead={lead} stored={stored} onDone={onDone} />;

  if (defaultForm.isPending) {
    return (
      <FormFrame footer={<CancelButton onClick={onDone} />}>
        <LoadingState />
      </FormFrame>
    );
  }

  if (defaultForm.isError || !defaultForm.data) {
    return (
      <FormFrame footer={<CancelButton onClick={onDone} />}>
        <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[#C9D9F3] bg-white p-8 text-center">
          <AlertCircle className="size-8 text-[#0B63F6]" />
          <p className="font-semibold text-[#142047]">Form Edit Lead tidak dapat dimuat</p>
          <p className="max-w-md text-sm text-[#667085]">{errorMessage(defaultForm.error, "Template form default tidak ditemukan.")}</p>
        </div>
      </FormFrame>
    );
  }

  return <EditFields lead={lead} stored={defaultForm.data.fields} onDone={onDone} />;
}
