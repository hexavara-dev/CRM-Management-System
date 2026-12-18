"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { id as idLocale } from "date-fns/locale";
import { Building2, CalendarDays, ChevronDown, Coins, Flag, FolderOpen, Handshake, House, Info, Landmark, Mail, Phone, Plus, Save, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Fragment, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Controller, FormProvider, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { LabelBadge } from "@/app/crm-configuration/leads-label/label-icons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ErrorText } from "@/components/ui/error-text";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RupiahInput } from "@/components/ui/rupiah-input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useCreateDeal, useCreateLeadAndDeal, useDealLeadOptions, type DealLeadOption } from "@/hooks/use-create-deal";
import type { PendingLeadDeal } from "@/app/leads/components/add-lead-form";
import { useFinancingBanks } from "@/hooks/use-financing-banks";
import { usePipelineStages } from "@/hooks/use-pipeline-stages";
import { errorMessage, useAllProjects } from "@/hooks/use-projects";
import { useAvailableReservationUnits } from "@/hooks/use-reservations";
import { formatRupiah } from "@/lib/helper";
import { cn } from "@/lib/utils";
import type { Deal } from "@/types/deal";
import { DealDocumentsTable, dealDocuments } from "./deal-documents";
import { AddLeadForm } from "@/app/leads/components/add-lead-form";
import { useAuth } from "@/components/auth/auth-provider";
import { hasPermission } from "@/lib/permissions";
import { useQueryClient } from "@tanstack/react-query";
import { CustomFieldControl, customPayload, fieldOf, sectionIconOf, useCustomFieldsForm, type DataField } from "./deal-template";
import { groupBySection } from "@/app/crm-configuration/form-template/form-preview";
import { dataFields } from "@/app/leads/components/add-lead-form";
import { Textarea } from "@/components/ui/textarea";
import { useDealForm, useDealTemplateOf } from "@/hooks/use-deal-form";
import { useDeals } from "@/hooks/use-deals";
import { useUsers } from "@/hooks/use-users";
import { isSystemKey } from "@/hooks/use-form-templates";

const PAYMENTS = [
  { value: "CASH", label: "Tunai", icon: Coins },
  { value: "KPR", label: "KPR", icon: Landmark },
  { value: "KPR_SHARIA", label: "KPR Syariah", icon: Landmark },
] as const;

const MAX_AMOUNT = 999_999_999_999;
/** Tanggal hari ini (WIB) sebagai YYYY-MM-DD, sama dengan backend. */
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
/** YYYY-MM-DD <-> Date lokal tanpa pergeseran zona waktu. */
const toDate = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1);
};
const toValue = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const dateLabel = (value: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(toDate(value));

/** `keepClosing`: Target Closing lama (Edit Deal) tetap boleh walau sudah lewat. */
const makeSchema = (keepClosing?: string) => z
  .object({
    leadId: z.string().min(1, "Pilih Lead."),
    projectId: z.string().min(1, "Pilih project."),
    unitId: z.string().min(1, "Pilih unit."),
    amount: z
      .string()
      .min(1, "Harga deal wajib diisi.")
      .refine((value) => Number(value) <= MAX_AMOUNT, "Harga deal terlalu besar."),
    paymentMethod: z.enum(["CASH", "KPR", "KPR_SHARIA"]),
    financingBankId: z.string(),
    expectedClosingDate: z
      .string()
      .min(1, "Target closing wajib diisi.")
        .refine((value) => value >= today() || value === keepClosing, "Target closing tidak boleh sebelum hari ini."),
    notes: z.string().max(10000, "Catatan terlalu panjang."),
    assignedUserId: z.string(),
  })
  .superRefine((data, context) => {
    if (data.paymentMethod !== "CASH" && !data.financingBankId) {
      context.addIssue({ code: "custom", path: ["financingBankId"], message: "Pilih bank pembiayaan." });
    }
  });
type FormData = z.infer<ReturnType<typeof makeSchema>>;

function Section({ icon: Icon, title, description, aside, children }: {
  icon: LucideIcon;
  title: string;
  description?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-xl border border-neutral-border p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-surface text-primary">
            <Icon className="size-5" />
          </span>
          <div>
            <h3 className="text-lg font-bold text-ink">{title}</h3>
            {description && <p className="text-sm text-ink-secondary">{description}</p>}
          </div>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Field({ label, required = true, info, error, hint, action, children }: {
  label: string;
  /** Tombol kecil di kanan label (mis. pintasan Tambah Lead). */
  action?: ReactNode;
  /** Penjelasan singkat, tampil saat ikon info disorot. */
  info?: string;
  required?: boolean;
  error?: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-center gap-1 text-sm font-semibold text-ink">
        {label} {required && <span className="text-danger">*</span>}
        {info && (
          <span title={info} aria-label={info} className="inline-flex text-primary">
            <Info className="size-4" />
          </span>
        )}
        {action && <span className="ml-auto">{action}</span>}
      </div>
      {children}
      {error ? <ErrorText className="mt-1">{error}</ErrorText> : hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}

function LeadCard({ lead }: { lead: DealLeadOption }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-neutral-border bg-neutral-surface p-3 sm:flex-row sm:items-center">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary-surface text-primary">
        <UserRound className="size-6" />
      </span>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-base font-bold text-ink">{lead.name}</span>
          {lead.labels.map((label) => (
            <LabelBadge key={label.id} name={label.name} color={label.color} icon={label.icon} />
          ))}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-secondary">
          <span className="inline-flex items-center gap-1.5">
            <Phone className="size-4" /> {lead.phone || "-"}
          </span>
          <span className="inline-flex min-w-0 items-center gap-1.5 break-all">
            <Mail className="size-4 shrink-0" /> {lead.email || "-"}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-2 border-neutral-border sm:border-l sm:pl-4">
        <Building2 className="size-5 shrink-0 text-primary" />
        <div>
          <p className="text-xs text-ink-muted">Project Diminati</p>
          <p className="text-sm font-semibold text-ink">{lead.project?.name ?? "-"}</p>
        </div>
      </div>
    </div>
  );
}

/** Render hanya saat terbuka agar isinya selalu baru. */
export function AddDealDialog({
  onClose,
  onCreated,
  initialLead,
  pendingLead,
  mode = "create",
  deal,
}: {
  onClose: () => void;
  onCreated: (deal: Deal) => void;
  /** Dipakai oleh Add Lead agar Deal langsung terhubung ke Lead yang baru disimpan. */
  initialLead?: DealLeadOption;
  /** "convert": dibuka dari detail Lead; judul dan deskripsi menyesuaikan. */
  mode?: "create" | "convert" | "edit";
  /** Deal yang diedit (mode "edit"); form mengikuti versi template saat Deal dibuat. */
  deal?: Deal;
  /** Lead dari Add Lead yang belum disimpan; disimpan bersamaan dengan Deal. */
  pendingLead?: PendingLeadDeal;
}) {
  const editing = mode === "edit" && !!deal;
  const leads = useDealLeadOptions();
  const dealUpdate = useDeals({}, false);
  const { users } = useUsers();
  const customer = deal?.lead?.customer;
  const dealLead: DealLeadOption | undefined = deal
    ? {
        id: deal.leadId ?? deal.id,
        name: customer ? `${customer.firstName} ${customer.lastName ?? ""}`.trim() : "Lead",
        email: customer?.email ?? null,
        phone: customer?.phoneNumber ?? null,
        project: deal.unit ? { id: deal.unit.variant.product.id, name: deal.unit.variant.product.name } : null,
        labels: deal.labels ?? deal.lead?.labels ?? [],
      }
    : undefined;
  const originalClosing = deal?.expectedClosingDate?.slice(0, 10) ?? "";
  const projects = useAllProjects({ isActive: true });
  const stages = usePipelineStages("deal");
  const banks = useFinancingBanks(true);
  const create = useCreateDeal();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canCreateLead = hasPermission(user, "leads.create");
  const [addLeadOpen, setAddLeadOpen] = useState(false);
  /** Lead dari pintasan Tambah Lead; dipakai sampai daftar Lead dimuat ulang. */
  const [newLead, setNewLead] = useState<DealLeadOption | null>(null);
  const createWithLead = useCreateLeadAndDeal();
  const [files, setFiles] = useState<Record<string, File>>({});
  const [showMissing, setShowMissing] = useState(false);
  const [closingOpen, setClosingOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const form = useForm<FormData>({
    resolver: zodResolver(makeSchema(editing ? originalClosing : undefined)),
    defaultValues: editing
      ? {
          leadId: dealLead?.id ?? "",
          projectId: deal.unit?.variant.product.id ?? "",
          unitId: deal.unitId ?? "",
          amount: String(deal.amount ?? deal.expectedAmount ?? ""),
          paymentMethod: deal.paymentMethod ?? "CASH",
          financingBankId: deal.financingBankId ?? "",
          expectedClosingDate: originalClosing,
          notes: deal.notes ?? "",
          assignedUserId: deal.assignedUserId ?? "",
        }
      : {
          leadId: pendingLead?.preview.id ?? initialLead?.id ?? "",
          projectId: pendingLead?.projectId ?? initialLead?.project?.id ?? "",
          unitId: "",
          amount: "",
          paymentMethod: "CASH",
          financingBankId: "",
          expectedClosingDate: "",
          notes: "",
          assignedUserId: "",
        },
  });
  const createTemplate = useDealForm(!editing);
  const editTemplate = useDealTemplateOf(deal?.id, editing);
  const template = editing ? editTemplate : createTemplate;
  const fields = template.data?.fields ?? [];
  const groups = groupBySection(fields).filter((group) => dataFields(group.fields).length > 0);
  const notesField = fieldOf(fields, "deal_notes");
  const customForm = useCustomFieldsForm(template.data?.fields, template.data?.versionId, editing ? deal.customValues : undefined);
  const [selectedLeadId, pickedProjectId, unitId, paymentMethod, closingDate] = useWatch({
    control: form.control,
    name: ["leadId", "projectId", "unitId", "paymentMethod", "expectedClosingDate"],
  });
  const errors = form.formState.errors;
  const lockedLead = editing ? dealLead : (pendingLead?.preview ?? initialLead);
  const lead =
    lockedLead?.id === selectedLeadId
      ? lockedLead
      : (leads.data?.find((item) => item.id === selectedLeadId) ?? (newLead?.id === selectedLeadId ? newLead : undefined));
  const activeProjects = projects.data?.data ?? [];
  // Project unit Deal yang diedit tetap tampil walau sudah nonaktif.
  const projectOptions =
    editing && deal.unit && !activeProjects.some((item) => item.id === deal.unit?.variant.product.id)
      ? [{ id: deal.unit.variant.product.id, name: deal.unit.variant.product.name }, ...activeProjects]
      : activeProjects;
  const units = useAvailableReservationUnits(pickedProjectId || undefined, selectedLeadId || undefined);
  const unit = units.data?.find((item) => item.id === unitId);
  const stage = editing
    ? (stages.data?.find((item) => item.id === deal.stageId) ?? deal.stage ?? undefined)
    : stages.data?.find((item) => item.isDefaultStage && item.isActive);
  // Unit Deal yang diedit bisa sudah tidak Available; tetap jadi pilihan bila project-nya sama.
  const keepUnit =
    editing && deal.unit && pickedProjectId === deal.unit.variant.product.id && !units.data?.some((item) => item.id === deal.unitId)
      ? deal.unit
      : null;
  const documents = editing ? [] : dealDocuments(stages.data?.find((item) => item.id === stage?.id)?.evidences ?? [], paymentMethod);
  const required = documents.filter((item) => item.isRequired);
  const missingRequired = required.filter((item) => !files[item.name]).length;
  const documentsRef = useRef<HTMLDivElement>(null);
  const uploaded = documents.filter((item) => files[item.name]).length;
  const progress = documents.length ? Math.round((uploaded / documents.length) * 100) : 100;
  const paymentLabel = PAYMENTS.find((p) => p.value === paymentMethod)?.label;

  const pickProject = (id: string) => {
    form.setValue("projectId", id, { shouldValidate: form.formState.isSubmitted });
    form.setValue("unitId", "");
    form.setValue("amount", "");
  };
  const pickLead = (option: DealLeadOption | undefined) => {
    form.setValue("leadId", option?.id ?? "", { shouldValidate: form.formState.isSubmitted });
    if (option?.project && projectOptions.some((item) => item.id === option.project?.id)) pickProject(option.project.id);
  };

  const submitDeal = form.handleSubmit(
    async (data) => {
      const customValid = await customForm.trigger();
      if (notesField?.required && !data.notes.trim()) {
        form.setError("notes", { message: `${notesField.label} wajib diisi.` });
        return;
      }
      if (!customValid || !template.data) return;
      const minimum = editing && data.unitId === deal.unitId ? 0 : Number(unit?.typeVariant.currentPrice ?? 0);
      if (Number(data.amount) < minimum) {
        form.setError("amount", { message: `Minimal harga jual resmi ${formatRupiah(minimum)}.` });
        return;
      }
      if (editing) {
        try {
          await dealUpdate.updateDeal({
            id: deal.id,
            data: {
              amount: Number(data.amount),
              expectedAmount: Number(data.amount),
              unitId: data.unitId,
              paymentMethod: data.paymentMethod,
              financingBankId: data.paymentMethod === "CASH" ? null : data.financingBankId,
              // Hanya dikirim bila berubah agar riwayat tidak mencatat perubahan palsu.
              ...(data.expectedClosingDate !== originalClosing ? { expectedClosingDate: data.expectedClosingDate } : {}),
              ...(data.assignedUserId ? { assignedUserId: data.assignedUserId } : {}),
              ...(notesField ? { notes: data.notes.trim() || null } : {}),
              customValues: customPayload(fields, customForm.getValues()),
            },
          });
          onClose();
        } catch {
          // Pesan error ditampilkan oleh mutation.
        }
        return;
      }
      setShowMissing(true);
      if (missingRequired > 0) {
        toast.error(`Lengkapi ${missingRequired} dokumen wajib di bagian Dokumen Persyaratan.`);
        // Bagian dokumen ada di bawah form; arahkan ke sana agar langsung terlihat.
        documentsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      try {
        const payload = {
          ...(pendingLead ? {} : { leadId: data.leadId }),
            unitId: data.unitId,
            amount: Number(data.amount),
            paymentMethod: data.paymentMethod,
            financingBankId: data.paymentMethod === "CASH" ? null : data.financingBankId,
            expectedClosingDate: data.expectedClosingDate,
            notes: notesField ? data.notes.trim() || null : null,
            templateVersionId: template.data.versionId,
            customValues: customPayload(fields, customForm.getValues()),
          };
        const uploadedDocuments = documents.flatMap(({ name }) => (files[name] ? [{ name, file: files[name] }] : []));
        const deal = pendingLead
          ? await createWithLead.mutateAsync({ lead: pendingLead.submission, payload, documents: uploadedDocuments })
          : await create.mutateAsync({ payload: payload as import("@/hooks/use-create-deal").CreateDealPayload, documents: uploadedDocuments });
        onCreated(deal);
      } catch (error) {
        // Pesan error ditampilkan oleh mutation; template yang berubah dimuat ulang.
        if (/form has changed/i.test(errorMessage(error, ""))) template.refetch();
      }
    },
    () => {
      setShowMissing(true);
      void customForm.trigger();
    },
  );
  const submit = (event: FormEvent<HTMLFormElement>) => submitDeal(event);
  const saving = create.isPending || createWithLead.isPending || dealUpdate.isUpdating;

  /** Kontrol field sistem Deal; label, placeholder, dan teks bantu mengikuti template. */
  const renderSystemField = (field: DataField) => {
    const help = field.helpText ?? undefined;
    switch (field.key) {
      case "deal_lead":
        return (
          <div key={field.key} className="col-span-full grid items-start gap-4 lg:grid-cols-[minmax(0,320px)_1fr]">
            <Field
              label={field.label}
              error={errors.leadId?.message}
              hint={help}
              action={
                !lockedLead && canCreateLead ? (
                  <button
                    type="button"
                    onClick={() => setAddLeadOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    <Plus className="size-3.5" />
                    Tambah Lead
                  </button>
                ) : undefined
              }
            >
              <SearchableSelect
                value={lead?.id}
                onChange={(id) => pickLead(leads.data?.find((item) => item.id === id))}
                placeholder={field.placeholder || "Pilih Lead"}
                icon={UserRound}
                searchPlaceholder="Cari nama, telepon, atau email"
                options={(lockedLead
                  ? [lockedLead, ...(leads.data ?? []).filter((item) => item.id !== lockedLead.id)]
                  : [...(newLead && !leads.data?.some((item) => item.id === newLead.id) ? [newLead] : []), ...(leads.data ?? [])]
                ).map((item) => ({
                  value: item.id,
                  label: item.name,
                  hint: [item.phone, item.email].filter(Boolean).join(" · "),
                }))}
                clearable={false}
                invalid={!!errors.leadId}
                disabled={!!lockedLead}
                triggerClassName="h-10 text-sm"
              />
            </Field>
            {lead && <LeadCard lead={lead} />}
          </div>
        );
      case "deal_project":
        return (
          <Field key={field.key} label={field.label} error={errors.projectId?.message} hint={help}>
            <SearchableSelect
              value={pickedProjectId || undefined}
              onChange={(id) => pickProject(id ?? "")}
              placeholder={field.placeholder || "Pilih project"}
              icon={Building2}
              options={projectOptions.map((item) => ({ value: item.id, label: item.name }))}
              clearable={false}
              invalid={!!errors.projectId}
              triggerClassName="h-10 text-sm"
            />
          </Field>
        );
      case "deal_unit":
        return (
          <Field
            key={field.key}
            label={field.label}
            error={errors.unitId?.message ?? (units.isError ? errorMessage(units.error, "Gagal memuat unit.") : undefined)}
            hint={pickedProjectId && units.data?.length === 0 ? "Tidak ada unit Available di project ini." : help}
          >
            <SearchableSelect
              value={unitId || undefined}
              onChange={(id) => {
                const next = units.data?.find((item) => item.id === id);
                form.setValue("unitId", id ?? "", { shouldValidate: form.formState.isSubmitted });
                // Unit semula kembali ke harga Deal; unit lain mengikuti harga jual resminya.
                const price = editing && id === deal.unitId ? String(deal.amount ?? deal.expectedAmount ?? "") : next ? String(next.typeVariant.currentPrice) : "";
                form.setValue("amount", price, { shouldValidate: form.formState.isSubmitted });
              }}
              placeholder={field.placeholder || "Pilih unit"}
              icon={House}
              options={[
                ...(keepUnit
                  ? [{ value: keepUnit.id, label: `${keepUnit.code} (${keepUnit.variant.name ?? "-"}) · unit Deal ini`, hint: keepUnit.typeVariant?.name ?? "" }]
                  : []),
                ...(units.data ?? []).map((item) => ({
                value: item.id,
                label: item.status === "AVAILABLE" ? `${item.code} (${item.variant.name})` : `${item.code} (${item.variant.name}) · direservasi lead ini`,
                hint: `${item.typeVariant.name} · ${formatRupiah(Number(item.typeVariant.currentPrice))}`,
              })),
              ]}
              loading={units.isLoading}
              disabled={!pickedProjectId}
              disabledHint="Pilih project terlebih dahulu"
              clearable={false}
              invalid={!!errors.unitId}
              triggerClassName="h-10 text-sm"
            />
          </Field>
        );
      case "deal_amount":
        return (
          <Field
            key={field.key}
            label={field.label}
            error={errors.amount?.message}
            hint={unit ? `Minimal harga jual resmi ${formatRupiah(Number(unit.typeVariant.currentPrice))}.` : help}
          >
            <Controller
              control={form.control}
              name="amount"
              render={({ field: input }) => (
                <RupiahInput
                  ref={input.ref}
                  name={input.name}
                  aria-label={field.label}
                  value={input.value}
                  onBlur={input.onBlur}
                  onValueChange={input.onChange}
                  leading={
                    <>
                      <Coins className="size-4 text-ink-muted" />
                      <span className="text-ink">Rp</span>
                    </>
                  }
                  className={cn("h-10", errors.amount && "border-destructive")}
                />
              )}
            />
          </Field>
        );
      case "deal_payment":
        return (
          <Fragment key={field.key}>
            <div className="min-w-0 sm:col-span-2">
              <Field label={field.label} hint={help}>
                <Controller
                  control={form.control}
                  name="paymentMethod"
                  render={({ field: input }) => (
                    <div role="radiogroup" aria-label={field.label} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_1.3fr]">
                      {PAYMENTS.map((payment) => (
                        <label
                          key={payment.value}
                          className="flex h-10 cursor-pointer items-center gap-2 whitespace-nowrap rounded-md border border-input px-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-neutral-surface has-[:checked]:font-medium has-[:checked]:text-primary"
                        >
                          <input
                            type="radio"
                            name="paymentMethod"
                            className="accent-primary"
                            checked={input.value === payment.value}
                            onChange={() => {
                              input.onChange(payment.value);
                              if (payment.value === "CASH") form.setValue("financingBankId", "");
                              form.clearErrors("financingBankId");
                            }}
                          />
                          <payment.icon aria-hidden="true" className="size-4 shrink-0" />
                          {payment.label}
                        </label>
                      ))}
                    </div>
                  )}
                />
              </Field>
            </div>
            {paymentMethod !== "CASH" && (
              <Field
                label="Bank Pembiayaan"
                error={errors.financingBankId?.message}
                hint={banks.isSuccess && !banks.data.length ? "Belum ada bank aktif, Deal KPR belum dapat dibuat." : undefined}
              >
                <Controller
                  control={form.control}
                  name="financingBankId"
                  render={({ field: input }) => (
                    <SearchableSelect
                      value={input.value || undefined}
                      onChange={(id) => input.onChange(id ?? "")}
                      placeholder="Pilih bank"
                      icon={Landmark}
                      options={(banks.data ?? []).map((bank) => ({ value: bank.id, label: bank.name }))}
                      loading={banks.isLoading}
                      clearable={false}
                      invalid={!!errors.financingBankId}
                      triggerClassName="h-10 text-sm"
                    />
                  )}
                />
              </Field>
            )}
          </Fragment>
        );
      case "deal_closing":
        return (
          <Field key={field.key} label={field.label} error={errors.expectedClosingDate?.message} hint={help}>
            <Popover open={closingOpen} onOpenChange={setClosingOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={field.label}
                  aria-invalid={!!errors.expectedClosingDate || undefined}
                  className={cn(
                    "flex h-10 w-full items-center gap-2 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive",
                    !closingDate && "text-muted-foreground",
                  )}
                >
                  <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-ink-muted" />
                  <span className="flex-1 text-left">{closingDate ? dateLabel(closingDate) : field.placeholder || "Pilih tanggal"}</span>
                  <ChevronDown className="size-4 shrink-0 opacity-50" />
                </button>
              </PopoverTrigger>
              {/* Dirender di dalam dialog agar kalender bisa diklik. */}
              <PopoverContent align="start" portalContainer={contentRef.current} className="z-[999] w-auto p-0">
                <Calendar
                  mode="single"
                  locale={idLocale}
                  selected={closingDate ? toDate(closingDate) : undefined}
                  defaultMonth={closingDate ? toDate(closingDate) : undefined}
                  disabled={{ before: toDate(today()) }}
                  onSelect={(date) => {
                    form.setValue("expectedClosingDate", date ? toValue(date) : "", { shouldValidate: form.formState.isSubmitted });
                    setClosingOpen(false);
                  }}
                />
              </PopoverContent>
            </Popover>
          </Field>
        );
      case "deal_stage":
        return (
          <Field
            key={field.key}
            label={field.label}
            required={false}
            info={editing ? "Fase diubah lewat tombol Ubah Fase di detail Deal." : "Fase awal deal diambil otomatis dari tahapan pertama Deals Pipeline."}
            hint={help ?? (editing ? "Fase saat ini; ubah lewat tombol Ubah Fase." : "Fase awal deal sesuai pengaturan pipeline deal.")}
          >
            <div className="flex min-h-10 items-center gap-2 rounded-md bg-primary-surface px-3 py-1.5 text-sm font-medium text-primary">
              <Flag className="size-4 shrink-0" />
              {editing ? stage?.name : `${stage?.name} (Otomatis)`}
            </div>
          </Field>
        );
      case "deal_notes":
        return (
          <div key={field.key} className="col-span-full">
            <Field label={field.label} required={field.required} error={errors.notes?.message} hint={help}>
              <Textarea
                {...form.register("notes")}
                aria-label={field.label}
                rows={3}
                maxLength={10000}
                placeholder={field.placeholder ?? undefined}
                aria-invalid={!!errors.notes || undefined}
              />
            </Field>
          </div>
        );
      default:
        return null;
    }
  };

  const loading = template.isLoading || (!lockedLead && leads.isLoading) || stages.isLoading || projects.isLoading;
  const failed = template.error ?? (lockedLead ? undefined : leads.error) ?? stages.error ?? projects.error;
  const blocked = failed
    ? errorMessage(failed, "Gagal memuat form Deal.")
    : loading
      ? null
      : !lockedLead && !leads.data?.length && !canCreateLead
        ? "Belum ada Lead yang dapat dibuatkan Deal."
        : !editing && !stage
          ? "Deals Pipeline belum memiliki tahapan default yang aktif."
          : null;

  return (
    <>
    <Dialog open onOpenChange={(open) => !open && !create.isPending && !createWithLead.isPending && onClose()}>
      <DialogContent ref={contentRef} className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl">
        <DialogHeader className="flex-row items-center gap-4 border-b border-neutral-border p-4 text-left sm:px-6">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary-surface text-primary">
            <Handshake className="size-7" />
          </span>
          <div>
            <DialogTitle className="text-lg font-bold">{editing ? "Edit Deal" : mode === "convert" ? "Konversi ke Deal" : "Tambah Deal"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Perbarui informasi Deal sesuai form template. Fase diubah lewat tombol Ubah Fase."
                : pendingLead
                ? "Lead dan Deal akan tersimpan bersamaan setelah informasi Deal lengkap."
                : mode === "convert"
                  ? "Lead ini akan menjadi Deal. Lengkapi informasi, unit, dan dokumen persyaratannya."
                  : "Buat data Deal baru dari Lead yang sudah ada dan lengkapi informasi serta dokumen persyaratannya."}
            </DialogDescription>
          </div>
        </DialogHeader>

        {loading || blocked ? (
          <div className="p-10 text-center text-sm text-ink-secondary">
            {blocked ?? "Memuat data..."}
            {!failed && !loading && !leads.data?.length && (
              <p className="mt-2">
                <Link href="/leads" className="font-medium text-primary hover:underline">
                  Buka Daftar Leads
                </Link>
              </p>
            )}
          </div>
        ) : (
          <FormProvider {...customForm}>
          <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
            <div className="scrollbar-styled min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:px-6">
              {groups.map((group, index) => (
                <Section
                  key={group.section?.key ?? `group-${index}`}
                  icon={sectionIconOf(group.section?.icon)}
                  title={group.section?.label ?? "Informasi Deal"}
                  description={group.section?.helpText ?? undefined}
                >
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {dataFields(group.fields).map((field) =>
                      isSystemKey(field.key) ? renderSystemField(field) : <CustomFieldControl key={field.key} field={field} />,
                    )}
                    {editing && index === groups.length - 1 && (
                      <Field label="Assigned Sales" error={errors.assignedUserId?.message}>
                        <Controller
                          control={form.control}
                          name="assignedUserId"
                          render={({ field: input }) => (
                            <SearchableSelect
                              value={input.value || undefined}
                              onChange={(id) => input.onChange(id ?? "")}
                              placeholder="Pilih sales"
                              icon={UserRound}
                              options={users.map((item) => ({ value: item.id, label: item.name || item.email || "User" }))}
                              clearable={false}
                              triggerClassName="h-10 text-sm"
                            />
                          )}
                        />
                      </Field>
                    )}
                  </div>
                </Section>
              ))}

              {!editing && (
              <div ref={documentsRef} className="scroll-mt-4">
              <Section
                icon={FolderOpen}
                title="Dokumen Persyaratan"
                description={`Lengkapi dokumen sesuai dengan tahapan deal (${stage?.name}) dan jenis pembayaran (${paymentLabel}).`}
                aside={
                  <div className="w-full shrink-0 sm:w-80">
                    <p className="mb-1 text-sm">
                      Dokumen {uploaded}/{documents.length} lengkap
                    </p>
                    <div className="flex items-center gap-2">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-primary-surface">
                        <div className="h-full bg-primary" style={{ width: `${progress}%` }} />
                      </div>
                      <span className="text-sm font-semibold">{progress}%</span>
                    </div>
                  </div>
                }
              >
                <DealDocumentsTable
                  documents={documents}
                  files={files}
                  showMissing={showMissing}
                  stageName={stage?.name}
                  paymentLabel={paymentLabel}
                  onChange={(name, file) =>
                    setFiles((current) => {
                      const next = { ...current };
                      if (file) next[name] = file;
                      else delete next[name];
                      return next;
                    })
                  }
                />
              </Section>
              </div>
              )}
            </div>
            <div className="flex flex-col-reverse gap-2 border-t border-neutral-border p-4 sm:flex-row sm:justify-between sm:px-6">
               <Button type="button" variant="outline" size="lg" className="px-6" onClick={onClose} disabled={saving}>
                Batal
              </Button>
               <Button type="submit" size="lg" disabled={saving} className="bg-primary px-6 text-white hover:bg-primary-hover">
                <Save className="size-4" />
                 {saving ? "Menyimpan..." : editing ? "Simpan Perubahan" : "Simpan Deal"}
              </Button>
            </div>
          </form>
          </FormProvider>
        )}
      </DialogContent>
    </Dialog>
    {addLeadOpen && (
      <Dialog open onOpenChange={setAddLeadOpen}>
        <DialogContent className="grid h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-h-[860px] max-w-none grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden rounded-2xl border border-primary/30 bg-neutral-surface p-0 shadow-2xl sm:w-[calc(100vw-4rem)] sm:max-w-[1280px]">
          <DialogHeader className="border-b border-primary/30 bg-[linear-gradient(110deg,#F7FAFF_0%,#FFFFFF_72%)] px-6 py-5 pr-14 text-left">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-surface text-primary shadow-sm">
                <UserRound className="size-5" />
              </span>
              <div>
                <DialogTitle className="text-xl font-bold tracking-tight text-ink">Add New Lead</DialogTitle>
                <DialogDescription className="mt-1 text-xs text-ink-tertiary">
                  Lead yang disimpan langsung dipilih pada form Deal.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <AddLeadForm
            hideDealOption
            onDone={() => setAddLeadOpen(false)}
            onDealRequested={() => setAddLeadOpen(false)}
            onCreated={(created) => {
              setNewLead(created);
              pickLead(created);
              queryClient.invalidateQueries({ queryKey: ["deal-lead-options"] });
            }}
          />
        </DialogContent>
      </Dialog>
    )}
    </>
  );
}
