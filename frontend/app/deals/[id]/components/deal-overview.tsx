"use client";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { FormField } from "@/hooks/use-form-templates";
import type { PipelineStage } from "@/hooks/use-pipeline-stages";
import { customFieldsOf, customValueText } from "../../components/deal-template";
import { formatRupiah, formatRupiahCompact } from "@/lib/helper";
import { resolvePipelineColor } from "@/lib/pipeline-color";
import { cn } from "@/lib/utils";
import type { Deal, DealHistory, DealPayment, DealPaymentStatus, DealPaymentType } from "@/types/deal";
import {
  BadgeInfo,
  Building2,
  CalendarDays,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Flag,
  Hourglass,
  KeyRound,
  Landmark,
  Link2,
  Phone,
  Tag,
  TrendingUp,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { DealPaymentSummary } from "./deal-payment-summary";
import { InfoRow, SectionCard, StageProgress } from "@/components/detail/detail-card";

const date = (value?: string | Date | null) =>
  value
    ? new Intl.DateTimeFormat("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(new Date(value))
    : "—";

const paymentLabels = {
  CASH: "Tunai",
  KPR: "KPR",
  KPR_SHARIA: "KPR Syariah",
};

function stageDates(
  history: DealHistory[],
  stages: PipelineStage[],
  deal: Deal,
) {
  // Riwayat berurut terbaru→terlama; dibalik agar masuk terakhir ke sebuah fase menang
  // (Deal yang dipindah mundur lalu maju lagi memakai tanggal masuk terbaru).
  const byId = new Map<string, string>();
  for (const row of [...history].reverse()) {
    if (row.action !== "stage_changed") continue;
    const stageChange = row.changes?.stageId;
    if (!stageChange || typeof stageChange !== "object") continue;
    const next = (stageChange as { new?: unknown }).new;
    if (typeof next === "string") byId.set(next, row.createdAt);
  }
  const first = stages[0];
  if (first && !byId.has(first.id)) byId.set(first.id, deal.createdAt);
  if (deal.stageId && !byId.has(deal.stageId))
    byId.set(deal.stageId, deal.createdAt);
  return byId;
}

export function DealOverview({
  deal,
  stages,
  history,
  payments,
  onCreatePayment,
  onUpdatePayment,
  onDeletePayment,
  onUploadPaymentEvidence,
  isSavingPayment,
  isDeletingPayment,
  isUploadingPaymentEvidence,
  onOpenDocuments,
  templateFields,
}: {
  deal: Deal;
  stages: PipelineStage[];
  history: DealHistory[];
  payments: DealPayment[];
  onCreatePayment: (data: { type: DealPaymentType; stageName: string; amount: number; status: DealPaymentStatus; dueDate: string; paidAt: string; notes: string }, evidence: File | null) => Promise<void>;
  onUpdatePayment: (paymentId: string, data: { type: DealPaymentType; stageName: string; amount: number; status: DealPaymentStatus; dueDate: string; paidAt: string; notes: string }, evidence: File | null) => Promise<void>;
  onDeletePayment: (paymentId: string) => Promise<void>;
  onUploadPaymentEvidence: (paymentId: string, file: File) => Promise<void>;
  isSavingPayment: boolean;
  isDeletingPayment: boolean;
  isUploadingPaymentEvidence: boolean;
  onOpenDocuments: () => void;
  /** Field template Deal; field tambahan beserta isiannya tampil di Keterangan. */
  templateFields?: FormField[];
}) {
  const customFields = customFieldsOf(templateFields ?? []);
  const sortedStages = [...stages]
    .filter((stage) => stage.isActive !== false)
    .sort((a, b) => a.position - b.position);
  const activeIndex = sortedStages.findIndex(
    (stage) => stage.id === deal.stageId,
  );
  const dates = stageDates(history, sortedStages, deal);
  const customer = deal.lead?.customer;
  const fullName = customer
    ? `${customer.firstName} ${customer.lastName || ""}`.trim()
    : "—";
  const latestActivity =
    deal.lastActivityAt ||
    deal.activities?.reduce<string | undefined>((latest, activity) => {
      if (!latest || new Date(activity.createdAt) > new Date(latest))
        return activity.createdAt;
      return latest;
    }, undefined) ||
    deal.createdAt;
  const daysSince = Math.max(
    0,
    Math.floor((Date.now() - new Date(latestActivity).getTime()) / 86_400_000),
  );
  const currentStage = sortedStages[activeIndex] ?? deal.stage;
  const configuredStageColor = currentStage?.color;
  const stageColor = resolvePipelineColor(configuredStageColor, "#F79009");
  const project = deal.unit?.variant.product;
  const documents = deal.attachments ?? [];
  const isLost = deal.status?.isFailedStatus === true;

  return (
    <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]">
      <div className="space-y-3">
        <SectionCard title="Informasi Deals" icon={BadgeInfo}>
          <div className="grid grid-cols-1 sm:grid-cols-2">
            <div className="flex flex-col gap-1 sm:pr-6">
              <InfoRow label="Project" icon={Building2}>
                {project?.name ? (
                  <span className="inline-flex max-w-full break-words rounded-md bg-success-bg px-2 py-0.5 text-xs leading-tight text-success">
                    {project.name}
                  </span>
                ) : (
                  "—"
                )}
              </InfoRow>
              <InfoRow label="Unit" icon={KeyRound}>
                {deal.unit?.code || "—"}
              </InfoRow>
              <InfoRow label="Harga Deals" icon={Tag}>
                <span
                  className="whitespace-nowrap"
                  title={formatRupiah(
                    Number(deal.amount ?? deal.expectedAmount ?? 0),
                  )}
                >
                  {formatRupiahCompact(
                    Number(deal.amount ?? deal.expectedAmount ?? 0),
                  )}
                </span>
              </InfoRow>
              <InfoRow label="Jenis Pembayaran" icon={CreditCard}>
                {deal.paymentMethod ? (
                  <span className="inline-flex rounded-md bg-primary-surface px-2 py-0.5 text-xs leading-tight text-primary">
                    {paymentLabels[deal.paymentMethod]}
                  </span>
                ) : (
                  "—"
                )}
              </InfoRow>
              <InfoRow label="Bank" icon={Landmark}>
                {deal.financingBank ? (
                  <span className="inline-flex items-center gap-2">
                    {deal.financingBank.logoUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={deal.financingBank.logoUrl}
                        alt={deal.financingBank.name}
                        className="size-5 rounded object-contain"
                      />
                    )}
                    {deal.financingBank.name}
                  </span>
                ) : (
                  deal.bankName || "—"
                )}
              </InfoRow>
            </div>
            <div className="flex flex-col gap-1 sm:border-l sm:border-neutral-border sm:pl-6">
              <InfoRow label="Target Closing" icon={CalendarDays}>
                {deal.expectedClosingDate
                  ? date(deal.expectedClosingDate)
                  : "—"}
              </InfoRow>
              <InfoRow
                label={isLost ? "Fase Deal Terakhir" : "Fase Deal"}
                icon={Flag}
              >
                <Badge
                  colorHex={stageColor}
                  className="h-auto max-w-full min-w-0 rounded-md px-2 py-1 leading-4 whitespace-normal break-normal line-clamp-2"
                >
                  {currentStage?.name || "Belum ada fase"}
                </Badge>
              </InfoRow>
              <InfoRow label="Status Deal" icon={BadgeInfo}>
                <span
                  className={cn(
                    "inline-flex rounded-md px-2 py-0.5 text-xs leading-tight",
                    isLost
                      ? "bg-danger-bg text-danger-pressed"
                      : "bg-primary-surface text-primary",
                  )}
                >
                  {deal.status?.name || "Aktif"}
                </span>
              </InfoRow>
              <InfoRow label="Last Activity" icon={CalendarDays}>
                {date(latestActivity)}
              </InfoRow>
              <InfoRow label="Hari" icon={Hourglass}>
                <span className="rounded-md bg-warning-bg px-2 py-0.5 text-xs text-warning">
                  {daysSince} hari
                </span>
              </InfoRow>
              <InfoRow label="Assigned Sales" icon={UserRound}>
                {deal.assignedUser?.name || "—"}
              </InfoRow>
              <InfoRow label="Sumber Lead" icon={Link2}>
                {deal.lead?.source?.name || "—"}
              </InfoRow>
            </div>
          </div>
        </SectionCard>

        <DealPaymentSummary
          payments={payments}
          dealAmount={Number(deal.amount ?? deal.expectedAmount ?? 0)}
          onCreate={onCreatePayment}
          onUpdate={onUpdatePayment}
          onDelete={onDeletePayment}
          onUploadEvidence={onUploadPaymentEvidence}
          saving={isSavingPayment}
          deleting={isDeletingPayment}
          uploadingEvidence={isUploadingPaymentEvidence}
        />

        <SectionCard
          title="Informasi Customer"
          icon={UserRound}
          action={
            customer && (
              <Button
                variant="outline"
                size="sm"
                asChild
                className="h-7 text-xs"
              >
                <Link href={`/customers/${customer.id}`}>
                  <ExternalLink className="mr-1 size-3" /> Lihat Customer
                </Link>
              </Button>
            )
          }
        >
          <InfoRow label="Nama">{fullName}</InfoRow>
          <InfoRow label="No. HP">
            {customer?.phoneNumber ? (
              <a
                href={`tel:${customer.phoneNumber}`}
                className="inline-flex items-center gap-2 text-primary"
              >
                <Phone className="size-3.5" /> {customer.phoneNumber}
              </a>
            ) : (
              "—"
            )}
          </InfoRow>
          <InfoRow label="Email">{customer?.email || "—"}</InfoRow>
          <InfoRow label="Alamat">{customer?.location || "—"}</InfoRow>
        </SectionCard>

        <SectionCard title="Keterangan" icon={FileText}>
          <InfoRow label="Minat Awal">{deal.lead?.needsNotes || "—"}</InfoRow>
          <InfoRow label="Catatan Deal">{deal.notes || "—"}</InfoRow>
          {customFields.map((field) => (
            <InfoRow key={field.key} label={field.label}>
              {customValueText(field, deal.customValues?.[field.key])}
            </InfoRow>
          ))}
        </SectionCard>
      </div>

      <div className="space-y-3">
        <SectionCard title="Progress Deals" icon={TrendingUp}>
          <StageProgress
            stages={sortedStages}
            currentIndex={activeIndex}
            dateOf={(stage) => date(dates.get(stage.id))}
            info={currentStage ? { title: `Status Saat Ini: ${currentStage.name}`, detail: currentStage.description ?? undefined } : undefined}
            emptyText="Pipeline Deal belum dikonfigurasi."
          />
        </SectionCard>

        <SectionCard
          title="Dokumen Penting"
          icon={FileText}
          action={
            <button
              type="button"
              onClick={onOpenDocuments}
              title="Buka tab Documents"
              className="text-xs font-medium text-primary hover:underline"
            >
              Lihat Semua ({documents.length})
            </button>
          }
        >
          {documents.length === 0 ? (
            <p className="py-5 text-center text-xs text-ink-tertiary">
              Belum ada dokumen Deal.
            </p>
          ) : (
            <div className="space-y-2">
              {documents.slice(0, 3).map((document) => (
                <div
                  key={document.id}
                  className="flex items-center gap-3 rounded-lg border border-neutral-border p-2.5"
                >
                  <FileText className="size-5 text-danger" />
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-xs font-medium text-ink">
                      {document.documentName ||
                        document.fileName ||
                        document.name}
                    </p>
                    {document.documentName && (
                      <p className="break-all text-[11px] text-ink-secondary">
                        {document.fileName}
                      </p>
                    )}
                    <p className="text-[11px] text-ink-tertiary">
                      {document.fileSize
                        ? `${Math.round(document.fileSize / 1024)} KB`
                        : "—"}{" "}
                      • {date(document.createdAt)}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    asChild
                  >
                    <a
                      href={document.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Download ${document.documentName || document.fileName || document.name}`}
                    >
                      <Download className="size-3.5" />
                    </a>
                  </Button>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
