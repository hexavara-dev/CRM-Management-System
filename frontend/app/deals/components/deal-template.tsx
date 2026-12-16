"use client";

import { FileText, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { LEAD_LABEL_ICONS } from "@/app/crm-configuration/leads-label/label-icons";
import { isFullRowField } from "@/app/crm-configuration/form-template/form-preview";
import { HelpText, LeadFormControl, buildSchema, dataFields, isEmpty, toPayload } from "@/app/leads/components/add-lead-form";
import { isSystemKey, type FormField } from "@/hooks/use-form-templates";
import { formatRupiah } from "@/lib/helper";
import { cn } from "@/lib/utils";

type Values = Record<string, unknown>;
export type DataField = FormField & { key: string };

/** Field tambahan (bukan field sistem Deal) pada template. */
export const customFieldsOf = (fields: FormField[]): DataField[] => dataFields(fields).filter((field) => !isSystemKey(field.key));

export const fieldOf = (fields: FormField[], key: string) => fields.find((field) => field.key === key);

export const sectionIconOf = (icon: string | null | undefined): LucideIcon => (icon && LEAD_LABEL_ICONS[icon]) || FileText;

/** Nilai tersimpan menjadi nilai form (angka/boolean disimpan sebagai teks di kontrol). */
export function customDefaults(fields: DataField[], values: Values | null | undefined): Values {
  return Object.fromEntries(
    fields.map((field) => {
      const value = values?.[field.key];
      if (Array.isArray(value)) return [field.key, value];
      if (field.type === "MULTISELECT") return [field.key, []];
      if (value === undefined || value === null) return [field.key, ""];
      return [field.key, String(value)];
    }),
  );
}

/** Isian field tambahan; payload kosong tidak dikirim per field, backend memvalidasi ulang. */
export const customPayload = (fields: FormField[], values: Values) => toPayload(customFieldsOf(fields), values, true);

/**
 * Form RHF terpisah untuk field tambahan template Deal. Form diisi ulang saat versi template berubah
 * (mis. dimuat ulang setelah konflik) dengan tetap mempertahankan isian yang ada.
 */
export function useCustomFieldsForm(fields: FormField[] | undefined, versionId: string | undefined, initial?: Values | null) {
  const custom = useMemo(() => customFieldsOf(fields ?? []), [fields]);
  const schemaRef = useRef(buildSchema(custom));
  schemaRef.current = buildSchema(custom);
  const resolver: Resolver<Values> = (values, context, options) => zodResolver(schemaRef.current)(values, context, options);
  const form = useForm<Values>({ resolver, defaultValues: customDefaults(custom, initial) });
  useEffect(() => {
    if (!versionId) return;
    const current = form.getValues();
    form.reset(customDefaults(custom, Object.keys(current).length ? { ...initial, ...current } : initial));
  }, [versionId]);
  return form;
}

/** Satu field tambahan; harus berada di dalam FormProvider form field tambahan. */
export function CustomFieldControl({ field, className }: { field: DataField; className?: string }) {
  return (
    <div className={cn("min-w-0", isFullRowField(field) && "col-span-full", className)}>
      <LeadFormControl field={field} isOwner />
      <HelpText field={field} />
    </div>
  );
}

const dateText = (value: string) => {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(new Date(year, month - 1, day));
};

/** Nilai field tambahan untuk tampilan detail Deal. */
export function customValueText(field: FormField, value: unknown) {
  if (isEmpty(value)) return "—";
  if (Array.isArray(value)) return value.join(", ");
  if (field.type === "BOOLEAN") return value === true || value === "true" ? "Ya" : "Tidak";
  if (field.type === "CURRENCY") return formatRupiah(Number(value));
  if (field.type === "DATE") return dateText(String(value));
  return String(value);
}
