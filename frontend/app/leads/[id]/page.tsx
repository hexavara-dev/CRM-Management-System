"use client";

import { AppSidebar } from "@/components/Sidebar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useActivities } from "@/hooks/use-activities";
import type { DealLeadOption } from "@/hooks/use-create-deal";
import { useArchiveLeadAction } from "@/hooks/use-lead-archive";
import { useLeadDetail } from "@/hooks/use-leads";
import { usePipelineStages } from "@/hooks/use-pipeline-stages";
import { Attachment } from "@/lib/data";
import { AttachmentRecord } from "@/types/activity";
import type { Lead } from "@/types/lead";
import { AddDealDialog } from "@/app/deals/components/add-deal-dialog";
import { UserRound } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { LeadHeader } from "./components/lead-header";
import { EditLeadForm } from "../components/edit-lead-form";
import { ScheduleSurveyDialog } from "./components/schedule-survey-dialog";
import { LeadSummary } from "./components/lead-summary";
import { LeadTabs } from "./components/lead-tabs";
import { activityTypeLabel } from "./components/tabs/activities-tab";
import { useLeadActivityTypeCatalog } from "@/hooks/use-lead-activity-types";
import { formatDate } from "@/lib/helper";
import { LeadArchiveDialog } from "../components/lead-archive-dialog";

/** Bentuk Lead yang dipakai dialog Deal (sama seperti daftar Lead di Tambah Deal). */
function toDealLeadOption(lead: Lead): DealLeadOption {
  const name = [lead.customer.firstName, lead.customer.lastName].filter(Boolean).join(" ");
  return {
    id: lead.id,
    name,
    email: lead.customer.email ?? null,
    phone: lead.customer.phoneNumber ?? null,
    project: lead.project ? { id: lead.project.id, name: lead.project.name } : null,
    labels: lead.labels,
  };
}

export default function LeadDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { data: lead, isLoading } = useLeadDetail(params.id);
  const { createLeadActivity } = useActivities();
  const activityTypes = useLeadActivityTypeCatalog();
  const { archiveLead, isArchiving } = useArchiveLeadAction();
  const pipelineStages = usePipelineStages("lead");
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isConvertDialogOpen, setIsConvertDialogOpen] = useState(false);
  const [isArchiveDialogOpen, setIsArchiveDialogOpen] = useState(false);
  const [isScheduleSurveyDialogOpen, setIsScheduleSurveyDialogOpen] = useState(false);

  const attachments = useMemo(
    () =>
      (lead?.attachments || []).map((att: AttachmentRecord) => {
        const activity = att.leadActivityId
          ? lead?.activities?.find((item) => item.id === att.leadActivityId)
          : undefined;
        return {
          id: att.id,
          entityType: "lead" as const,
          entityId: lead?.id || "",
          name: att.fileName || att.name || "",
          fileUrl: att.fileUrl,
          fileType: att.fileType || "application/octet-stream",
          fileSize: att.fileSize || 0,
          uploadedAt: new Date(att.createdAt),
          uploadedByName: att.uploadedBy?.name || undefined,
          activityLabel: activity
            ? `${activityTypeLabel(activity.activityType, activityTypes.byId)} · ${formatDate(new Date(activity.activityDate ?? activity.createdAt))}`
            : undefined,
        };
      }),
    [lead, activityTypes.byId],
  ) as Attachment[];

  // Konversi memakai dialog Tambah Deal (mode "convert") agar aturan Deal yang sama berlaku.
  const handleOpenConvert = () => {
    if (lead) setIsConvertDialogOpen(true);
  };

  const handleAddActivity = async (data: {
    type: string;
    description: string;
    activityDate: string;
  }) => {
    try {
      return await createLeadActivity({
        leadId: params.id,
        activityType: data.type,
        activityDate: data.activityDate,
        notes: {
          create: {
            title: activityTypes.byId.get(data.type)?.name ?? data.type,
            content: data.description,
          },
        },
      });
    } catch (error) {
      console.error("Failed to add activity:", error);
      throw error;
    }
  };

  if (isLoading) {
    return (
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset>
          <div className="flex items-center justify-center h-full">
            <p>Loading lead...</p>
          </div>
        </SidebarInset>
      </SidebarProvider>
    );
  }

  if (!lead) {
    return (
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset>
          <div className="flex items-center justify-center h-full">
            <p>Lead not found</p>
          </div>
        </SidebarInset>
      </SidebarProvider>
    );
  }

  return (
    <SidebarProvider className="overflow-hidden lg:h-svh">
      <AppSidebar />
      <SidebarInset className="min-w-0 overflow-x-hidden lg:min-h-0">
        <div className="flex h-full min-w-0 flex-col overflow-x-hidden">
          <LeadHeader
            lead={lead}
            onEditClick={() => setIsEditDialogOpen(true)}
            onScheduleSurveyClick={() => setIsScheduleSurveyDialogOpen(true)}
            onConvertClick={handleOpenConvert}
            onArchiveClick={() => setIsArchiveDialogOpen(true)}
          />
          <div className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto bg-neutral-surface p-4">
            <div className="mx-auto flex min-h-full min-w-0 max-w-[1500px] flex-col space-y-3">
              <LeadSummary lead={lead} />
              <LeadTabs
                lead={lead}
                stages={pipelineStages.data ?? []}
                attachments={attachments}
                onAddActivity={handleAddActivity}
                onAddVisit={() => setIsScheduleSurveyDialogOpen(true)}
              />
            </div>
          </div>
        </div>
      </SidebarInset>

      <ScheduleSurveyDialog
        lead={lead}
        open={isScheduleSurveyDialogOpen}
        onOpenChange={setIsScheduleSurveyDialogOpen}
      />

      <LeadArchiveDialog
        open={isArchiveDialogOpen}
        leadName={`${lead.customer.firstName} ${lead.customer.lastName || ""}`.trim()}
        isSubmitting={isArchiving}
        onOpenChange={setIsArchiveDialogOpen}
        onSubmit={async ({ category, reason }) => {
          await archiveLead({ id: params.id, category, reason });
          router.push("/leads/archive");
        }}
      />

      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="grid h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-h-[860px] max-w-none grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden rounded-2xl border border-primary/30 bg-neutral-surface p-0 shadow-2xl sm:w-[calc(100vw-4rem)] sm:max-w-[1280px]">
          <DialogHeader className="border-b border-primary/30 bg-[linear-gradient(110deg,#F7FAFF_0%,#FFFFFF_72%)] px-6 py-5 pr-14">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-surface text-primary shadow-sm">
                <UserRound className="size-5" />
              </span>
              <div>
                <DialogTitle className="text-xl font-bold tracking-tight text-ink">Edit Lead</DialogTitle>
                <DialogDescription className="mt-1 text-xs text-ink-tertiary">
                  Perbarui data Lead sesuai form template saat Lead dibuat.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          {isEditDialogOpen && <EditLeadForm lead={lead} onDone={() => setIsEditDialogOpen(false)} />}
        </DialogContent>
      </Dialog>

      {isConvertDialogOpen && lead && (
        <AddDealDialog
          mode="convert"
          initialLead={toDealLeadOption(lead)}
          onClose={() => setIsConvertDialogOpen(false)}
          onCreated={() => setIsConvertDialogOpen(false)}
        />
      )}
    </SidebarProvider>
  );
}
