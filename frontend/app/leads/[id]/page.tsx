"use client";

import { AppSidebar } from "@/components/Sidebar";
import Typography from "@/components/Typography";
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
import { FormInput } from "@/components/ui/form-input";
import FormSelect from "@/components/ui/form-select";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useActivities } from "@/hooks/use-activities";
import type { DealLeadOption } from "@/hooks/use-create-deal";
import { useArchiveLeadAction } from "@/hooks/use-lead-archive";
import { useLeadLabels } from "@/hooks/use-lead-labels";
import { useActiveLeadSources } from "@/hooks/use-lead-sources";
import { useLeadDetail, useLeads } from "@/hooks/use-leads";
import { useLocations } from "@/hooks/use-locations";
import { usePipelineStages } from "@/hooks/use-pipeline-stages";
import { useUsers } from "@/hooks/use-users";
import { Attachment } from "@/lib/data";
import {
  LeadFormData,
  LeadFormInput,
  leadFormSchema,
} from "@/schemas/lead.schema";
import { AttachmentRecord } from "@/types/activity";
import type { Lead } from "@/types/lead";
import { AddDealDialog } from "@/app/deals/components/add-deal-dialog";
import { zodResolver } from "@hookform/resolvers/zod";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { LeadLabelMultiSelect } from "../components/lead-label-multi-select";
import { LeadHeader } from "./components/lead-header";
import { ScheduleSurveyDialog } from "./components/schedule-survey-dialog";
import { LeadSummary } from "./components/lead-summary";
import { LeadTabs } from "./components/lead-tabs";
import { activityTypeLabel } from "./components/tabs/activities-tab";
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
  const { user } = useAuth();
  const { createLeadActivity } = useActivities();
  const { updateLead, isUpdating } = useLeads();
  const { archiveLead, isArchiving } = useArchiveLeadAction();
  const pipelineStages = usePipelineStages("lead");
  const { locations } = useLocations();
  const { users } = useUsers();
  const { sources } = useActiveLeadSources();
  const leadLabelsQuery = useLeadLabels(undefined, 1, 100);
  const assignedLabelIds = new Set(
    lead?.labels?.map((label) => label.id) ?? [],
  );
  const leadLabels = (leadLabelsQuery.data?.data ?? []).filter(
    (label) => label.isActive || assignedLabelIds.has(label.id),
  );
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
            ? `${activityTypeLabel(activity.activityType)} · ${formatDate(new Date(activity.activityDate ?? activity.createdAt))}`
            : undefined,
        };
      }),
    [lead],
  ) as Attachment[];

  const editForm = useForm<LeadFormInput, unknown, LeadFormData>({
    resolver: zodResolver(leadFormSchema),
    defaultValues: {
      salutation: "",
      gender: "",
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      organizationName: "",
      organizationLocation: "",
      location: "",
      company: "",
      stageId: "",
      source: "",
      notes: "",
      labelIds: [],
      priority: "MEDIUM",
    },
  });

  const locationOptions = useMemo(
    () =>
      locations.map((location) => ({
        value: location.id,
        label: location.name,
      })),
    [locations],
  );

  const getLocationNameById = (locationId?: string) => {
    if (!locationId) return "";
    return locations.find((location) => location.id === locationId)?.name || "";
  };

  const handleOpenEdit = () => {
    if (lead) {
      editForm.reset({
        salutation: lead.customer.salutation || "",
        gender: lead.customer.gender || "",
        firstName: lead.customer.firstName,
        lastName: lead.customer.lastName || "",
        email: lead.customer.email || "",
        phone: lead.customer.phoneNumber || "",
        organizationName: lead.customer.organization?.name || "",
        organizationLocation: lead.customer.organization?.location || "",
        locationId: lead.locationId || "",
        assignedUserId: lead.assignedUser?.id || "",
        stageId: lead.stageId || "",
        sourceId: lead.source?.id || "",
        labelIds: lead.labels?.map((label) => label.id) ?? [],
        priority: lead.priority ?? "MEDIUM",
      });
      setIsEditDialogOpen(true);
    }
  };

  // Konversi memakai dialog Tambah Deal (mode "convert") agar aturan Deal yang sama berlaku.
  const handleOpenConvert = () => {
    if (lead) setIsConvertDialogOpen(true);
  };

  const onSubmitEdit = async (data: LeadFormData) => {
    try {
      await updateLead({
        id: params.id,
        data: {
          ...data,
          // Fase hanya berubah lewat panel Ubah Fase / Pipeline.
          stageId: undefined,
          location: getLocationNameById(data.locationId),
          assignedUserId:
            user?.role === "owner" ? data.assignedUserId : undefined,
        },
      });
      setIsEditDialogOpen(false);
    } catch (error) {
      console.error("Failed to update lead:", error);
    }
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
            title: data.type,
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
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0 overflow-x-hidden">
        <div className="flex h-full min-w-0 flex-col overflow-x-hidden">
          <LeadHeader
            lead={lead}
            onEditClick={handleOpenEdit}
            onScheduleSurveyClick={() => setIsScheduleSurveyDialogOpen(true)}
            onConvertClick={handleOpenConvert}
            onArchiveClick={() => setIsArchiveDialogOpen(true)}
          />
          <div className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto bg-[#FAFBFC] p-4">
            <div className="mx-auto min-w-0 max-w-[1500px] space-y-3">
              <LeadSummary lead={lead} />
              <LeadTabs
                lead={lead}
                stages={pipelineStages.data ?? []}
                attachments={attachments}
                onAddActivity={handleAddActivity}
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
        <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
          <DialogHeader className="shrink-0 border-b px-6 py-4">
            <DialogTitle>Edit Lead</DialogTitle>
            <DialogDescription>
              Update the lead information below.
            </DialogDescription>
          </DialogHeader>
          <FormProvider {...editForm}>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
              <form
                id="edit-lead-form"
                onSubmit={editForm.handleSubmit(onSubmitEdit)}
                className="grid grid-cols-2 items-start gap-x-6 gap-y-4"
              >
                <div className="grid grid-cols-2 gap-4 h-max">
                  <div className="border-b pb-1.5 col-span-2">
                    <Typography as="h3" weight="medium" color="black">
                      Biodata
                    </Typography>
                  </div>
                  <FormSelect
                    searchable
                    filterOptionsBySearch
                    searchPlaceholder="Cari..."
                    name="salutation"
                    label="Salutation"
                    options={[
                      { value: "Mr", label: "Mr" },
                      { value: "Mrs", label: "Mrs" },
                      { value: "Ms", label: "Ms" },
                      { value: "Dr", label: "Dr" },
                    ]}
                    placeholder="Select"
                    className="col-span-1"
                  />
                  <FormSelect
                    searchable
                    filterOptionsBySearch
                    searchPlaceholder="Cari..."
                    name="gender"
                    label="Gender"
                    options={[
                      { value: "male", label: "Male" },
                      { value: "female", label: "Female" },
                    ]}
                    placeholder="Select"
                    className="col-span-1"
                  />
                  <FormInput
                    name="firstName"
                    label="First Name"
                    placeholder="First Name"
                    className="col-span-1"
                  />
                  <FormInput
                    name="lastName"
                    label="Last Name"
                    placeholder="Last Name"
                    className="col-span-1"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4 h-max">
                  <div className="border-b pb-1.5 col-span-2">
                    <Typography as="h3" weight="medium" color="black">
                      Contacts
                    </Typography>
                  </div>
                  <FormInput
                    name="email"
                    label="Email"
                    type="email"
                    placeholder="email@example.com"
                    className="col-span-1"
                  />
                  <FormInput
                    name="phone"
                    label="Phone"
                    placeholder="+62 xxx xxxx xxxx"
                    className="col-span-1"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4 h-max">
                  <div className="border-b pb-1.5 col-span-2">
                    <Typography as="h3" weight="medium" color="black">
                      Organizations (Optional)
                    </Typography>
                  </div>
                  <FormInput
                    name="organizationName"
                    label="Organization Name"
                    placeholder="Company Name"
                    className="col-span-1"
                  />
                  <FormInput
                    name="organizationLocation"
                    label="Organization Location"
                    placeholder="Input Adress"
                    className="col-span-1"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4 h-max">
                  <div className="border-b pb-1.5 col-span-2">
                    <Typography as="h3" weight="medium" color="black">
                      Additional Info
                    </Typography>
                  </div>
                  <FormSelect
                    searchable
                    filterOptionsBySearch
                    searchPlaceholder="Cari..."
                    name="locationId"
                    label="Unit"
                    placeholder="Select location"
                    className="col-span-1"
                    options={locationOptions}
                    disabled={locationOptions.length === 0}
                  />

                  {user?.role === "owner" && (
                    <FormSelect
                      searchable
                      filterOptionsBySearch
                      searchPlaceholder="Cari..."
                      name="assignedUserId"
                      label="Assigned Sales"
                      placeholder="Select sales"
                      className="col-span-1"
                      options={users.map((u) => ({
                        value: u.id,
                        label: u.name,
                      }))}
                      disabled={users.length === 0}
                    />
                  )}

                  <FormSelect
                    searchable
                    filterOptionsBySearch
                    searchPlaceholder="Cari..."
                    name="sourceId"
                    label="Source"
                    placeholder="Select source"
                    className="col-span-1"
                    options={sources.map((s) => ({
                      value: s.id,
                      label: s.name,
                    }))}
                    disabled={sources.length === 0}
                  />
                  <FormSelect
                    searchable
                    filterOptionsBySearch
                    searchPlaceholder="Cari..."
                    name="priority"
                    label="Prioritas"
                    className="col-span-1"
                    options={[
                      { value: "LOW", label: "Rendah" },
                      { value: "MEDIUM", label: "Sedang" },
                      { value: "HIGH", label: "Tinggi" },
                    ]}
                    placeholder="Pilih prioritas"
                  />
                  <LeadLabelMultiSelect
                    labels={leadLabels}
                    isLoading={leadLabelsQuery.isLoading}
                  />
                </div>
              </form>
            </div>
            <DialogFooter className="mx-0 mb-0 shrink-0 rounded-b-xl border-x-0 border-b-0 border-t px-6 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" form="edit-lead-form" disabled={isUpdating}>
                {isUpdating ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </FormProvider>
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
