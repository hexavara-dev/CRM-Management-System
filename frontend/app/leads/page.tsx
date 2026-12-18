"use client";
import { LabelBadge } from "@/app/crm-configuration/leads-label/label-icons";
import { AddLeadForm, type PendingLeadDeal } from "@/app/leads/components/add-lead-form";
import { AddDealDialog } from "@/app/deals/components/add-deal-dialog";
import { LeadArchiveDialog } from "@/app/leads/components/lead-archive-dialog";
import {
  type LeadDateRange,
  LeadsPipelineTab,
} from "@/app/leads/components/leads-pipeline-tab";
import { AppSidebar } from "@/components/Sidebar";
import { useAuth } from "@/components/auth/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WhatsAppLink } from "@/components/ui/whatsapp-link";
import { useLeadLabels } from "@/hooks/use-lead-labels";
import { useArchiveLeadAction } from "@/hooks/use-lead-archive";
import { useActiveLeadSources } from "@/hooks/use-lead-sources";
import { useLeads } from "@/hooks/use-leads";
import { useLeadsTable } from "@/hooks/use-leads-table";
import { KpiCard } from "@/components/ui/kpi-card";
import { apiErrorMessage } from "@/lib/api-error";
import { hasPermission } from "@/lib/permissions";
import { usePipelineStages } from "@/hooks/use-pipeline-stages";
import { useAllProjects } from "@/hooks/use-projects";
import { useUsers } from "@/hooks/use-users";
import { Lead } from "@/types/lead";
import type { ColumnDef } from "@tanstack/react-table";
import {
  ArrowUpDown,
  CalendarDays,
  Clock3,
  Flame,
  Handshake,
  Sparkles,
  Users,
  Columns3,
  List,
  MoreVertical,
  Plus,
  Search,
  Upload,
  UserRound,
} from "lucide-react";
import { MobileRecordList, type MobileRecordItem } from "@/components/crm/mobile-record-list";
import { MobileQuickActionSheet, type QuickActionValues } from "@/components/crm/mobile-quick-action-sheet";
import { useLeadStageMove } from "@/app/leads/components/use-lead-stage-move";
import { useLeadActivityTypeCatalog } from "@/hooks/use-lead-activity-types";
import { activityTypeLabel } from "@/app/leads/[id]/components/tabs/activities-tab";
import { RecordNotesTooltip } from "@/components/crm/record-notes-tooltip";
import type { QuickLastActivity } from "@/components/crm/mobile-quick-action-sheet";
import { useActivities } from "@/hooks/use-activities";
import { formatRupiah } from "@/lib/helper";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  type ReactNode,
  useDeferredValue,
  useCallback,
  useMemo,
  useState,
} from "react";
import type { DateRange } from "react-day-picker";

const formatLeadDate = (value?: string) =>
  value
    ? new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(new Date(value))
    : "-";

const getLastUpdate = (lead: Lead) => {
  const latestActivity = lead.activities?.reduce<string | undefined>(
    (latest, activity) =>
      !latest || new Date(activity.createdAt) > new Date(latest)
        ? activity.createdAt
        : latest,
    undefined,
  );
  return latestActivity || lead.createdAt;
};

const getDaysSince = (value: string) =>
  Math.max(
    0,
    Math.floor(
      (new Date().setHours(0, 0, 0, 0) - new Date(value).setHours(0, 0, 0, 0)) /
        86_400_000,
    ),
  );

const dateValue = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const dateLabel = (date: Date) =>
  date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

function SidebarAwareLeadsTable({
  children,
}: { children: (isSidebarCollapsed: boolean) => ReactNode }) {
  const { state, isMobile } = useSidebar();
  return <>{children(!isMobile && state === "collapsed")}</>;
}

export default function LeadsPage() {
  const [search, setSearch] = useState("");
  const [projectFilter, setProjectFilter] = useState("all");
  const [stageFilter, setStageFilter] = useState("all");
  const [salesFilter, setSalesFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [prospectFilter, setProspectFilter] = useState("all");
  // Pipeline menampilkan seluruh Lead sampai user secara eksplisit memilih periode.
  const [pipelineDateRange, setPipelineDateRange] = useState<LeadDateRange>({
    from: "",
    to: "",
  });
  const deferredSearch = useDeferredValue(search.trim());
  const pipelinePeriod: DateRange | undefined = pipelineDateRange.from
    ? {
        from: new Date(`${pipelineDateRange.from}T00:00:00`),
        to: pipelineDateRange.to
          ? new Date(`${pipelineDateRange.to}T00:00:00`)
          : undefined,
      }
    : undefined;
  const pipelinePeriodLabel = pipelinePeriod?.from
    ? pipelinePeriod.to
      ? `${dateLabel(pipelinePeriod.from)} – ${dateLabel(pipelinePeriod.to)}`
      : dateLabel(pipelinePeriod.from)
    : "Semua Periode";
  // Periode (tanggal Lead dibuat) dipakai bersama oleh tab List dan Pipeline.
  const periodPicker = (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          title="Periode Leads (tanggal lead dibuat)"
          className="h-9 w-full justify-start text-sm font-normal"
        >
          <CalendarDays className="mr-2 size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 truncate">{pipelinePeriodLabel}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto p-0">
        <Calendar
          mode="range"
          numberOfMonths={2}
          selected={pipelinePeriod}
          onSelect={(range) =>
            setPipelineDateRange({
              from: range?.from ? dateValue(range.from) : "",
              to: range?.to ? dateValue(range.to) : "",
            })
          }
        />
        {pipelineDateRange.from && (
          <div className="flex justify-end border-t p-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setPipelineDateRange({ from: "", to: "" })}>
              Semua Periode
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );

  const {
    leads,
    isLoading,
    isError,
    error,
    serverPagination,
    transitionLeadStage,
    transitionLeadStageWithViewing,
    isTransitioningStage,
  } =
    useLeadsTable({
      filters: {
        search: deferredSearch || undefined,
        projectId: projectFilter === "all" ? undefined : projectFilter,
        stageId: stageFilter === "all" ? undefined : stageFilter,
        assignedUserId: salesFilter === "all" ? undefined : salesFilter,
        sourceId: sourceFilter === "all" ? undefined : sourceFilter,
        labelId: prospectFilter === "all" ? undefined : prospectFilter,
        createdFrom: pipelineDateRange.from ? new Date(`${pipelineDateRange.from}T00:00:00`).toISOString() : undefined,
        createdTo: pipelineDateRange.from
          ? new Date(`${pipelineDateRange.to || pipelineDateRange.from}T23:59:59.999`).toISOString()
          : undefined,
      },
    });
  const { user } = useAuth();
  // KPI ringkasan seluruh Lead aktif (belum jadi Deal) dalam cakupan user, sama untuk kedua tab.
  const { summary: leadSummary } = useLeads({
    page: 1,
    limit: 1,
    useServerPagination: true,
    additionalParams: {
      assignedUserId: user?.role === "owner" ? undefined : user?.id,
      isDeleted: false,
      converted: false,
      summary: "1",
    },
    getAll: !!user,
  });
  const canCreateLead = hasPermission(user, "leads.create");
  const canUpdateLead = hasPermission(user, "leads.update");
  const canDeleteLead = hasPermission(user, "leads.delete");

  const pipelineStagesQuery = usePipelineStages("lead");
  const stages = (pipelineStagesQuery.data ?? []).filter(
    (stage) => stage.isActive,
  );
  const { users } = useUsers();
  const { sources } = useActiveLeadSources();
  const leadLabelsQuery = useLeadLabels(undefined, 1, 100);
  const leadLabels = (leadLabelsQuery.data?.data ?? []).filter(
    (label) => label.isActive,
  );

  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const mobileLeadItems: MobileRecordItem[] = leads.map((lead) => ({
    id: lead.id,
    href: `/leads/${lead.id}`,
    name: [lead.customer?.firstName, lead.customer?.lastName].filter(Boolean).join(" ") || "Tanpa nama",
    lines: [
      lead.project?.name || lead.location?.name,
      [lead.source?.name, lead.campaign?.name].filter(Boolean).join(" - "),
    ],
    labels: lead.labels,
    time: lead.createdAt,
  }));
  // Quick action mobile: catat aktivitas & ubah fase langsung dari daftar.
  const [quickLeadId, setQuickLeadId] = useState<string | null>(null);
  const [quickSaving, setQuickSaving] = useState(false);
  const quickLead = leads.find((lead) => lead.id === quickLeadId) ?? null;
  const quickItem = mobileLeadItems.find((item) => item.id === quickLeadId) ?? null;
  const activityTypes = useLeadActivityTypeCatalog();
  const leadLastActivity = useCallback(
    (lead?: Lead | null): QuickLastActivity | null => {
      const last = lead?.activities?.[0];
      return last
        ? { label: activityTypeLabel(last.activityType, activityTypes.byId), at: last.activityDate ?? last.createdAt, actorName: last.actor?.name, note: last.notes?.[0]?.content }
        : null;
    },
    [activityTypes.byId],
  );
  const { createLeadActivity } = useActivities();
  const queryClient = useQueryClient();
  const leadStageMove = useLeadStageMove({
    stages,
    transitionLeadStage,
    transitionLeadStageWithViewing,
    saving: isTransitioningStage,
  });
  const saveQuickAction = async ({ stageId, typeId, description }: QuickActionValues) => {
    if (!quickLead) return false;
    setQuickSaving(true);
    try {
      if (typeId && description) {
        await createLeadActivity({
          leadId: quickLead.id,
          activityType: typeId,
          activityDate: new Date().toISOString(),
          notes: { create: { title: activityTypes.byId.get(typeId)?.name ?? typeId, content: description } },
        });
        await queryClient.invalidateQueries({ queryKey: ["leads"] });
      }
      const target = stageId ? stages.find((stage) => stage.id === stageId) : undefined;
      setQuickLeadId(null);
      // Pindah fase memakai alur yang sama dengan Pipeline (evidence & jadwal survey).
      if (target) void leadStageMove.requestMove(quickLead, target);
      return true;
    } catch {
      // Toast ditangani mutation.
      return false;
    } finally {
      setQuickSaving(false);
    }
  };
  const [leadForNewDeal, setLeadForNewDeal] = useState<PendingLeadDeal | null>(null);

  const [leadToArchive, setLeadToArchive] = useState<Lead | null>(null);
  const { archiveLead, isArchiving } = useArchiveLeadAction();
  const router = useRouter();

  const columns = useMemo<ColumnDef<Lead>[]>(
    () => [
      {
        id: "name",
        header: "Nama Customer",
        size: 150,
        accessorFn: (row) =>
          `${row.customer.firstName} ${row.customer.lastName || ""}`.trim(),
        cell: ({ row }) => {
          const lead = row.original;
          const name = row.getValue("name") as string;
          return (
            <div className="min-w-36 space-y-0.5">
              <button
                type="button"
                className="block cursor-pointer text-left font-semibold text-ink hover:text-primary"
                onClick={() => router.push(`/leads/${lead.id}`)}
              >
                {name}
              </button>
              <WhatsAppLink phone={lead.customer.phoneNumber} />
            </div>
          );
        },
      },
      {
        id: "project",
        header: "Product Diminati",
        size: 200,
        accessorFn: (row) => row.project?.name || row.location?.name || "-",
        cell: ({ row }) =>
          row.original.project?.name || row.original.location?.name ? (
            <span
              title={row.original.project?.name || row.original.location?.name}
              className="block max-w-full truncate rounded-md bg-primary-surface px-2 py-1 text-[11px] font-medium text-primary"
            >
              {row.original.project?.name || row.original.location?.name}
            </span>
          ) : (
            "-"
          ),
      },
      {
        id: "prospect",
        header: "Prospek",
        size: 145,
        accessorFn: (row) =>
          row.labels?.map((label) => label.name).join(", ") || "-",
        cell: ({ row }) => (
          <RecordNotesTooltip notes={row.original.needsNotes} lastActivity={leadLastActivity(row.original)}>
            {row.original.labels?.length ? (
              <div className="flex flex-col items-start gap-1">
                {row.original.labels.map((label) => (
                  <LabelBadge
                    key={label.id}
                    name={label.name}
                    color={label.color}
                    icon={label.icon}
                    className="lead-list-label"
                  />
                ))}
              </div>
            ) : (
              <span>-</span>
            )}
          </RecordNotesTooltip>
        ),
      },
      {
        id: "createdAt",
        size: 112,
        header: () => (
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            Tanggal Leads <ArrowUpDown className="size-3" />
          </span>
        ),
        accessorFn: (row) => row.createdAt,
        cell: ({ row }) => (
          <span className="whitespace-nowrap">
            {formatLeadDate(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: "stage",
        header: "Fase Leads",
        size: 130,
        accessorFn: (row) => row.stage?.name || "-",
        cell: ({ row }) =>
          row.original.stage ? (
            <Badge colorHex={row.original.stage.color || "#E8EDF5"}>
              {row.original.stage.name}
            </Badge>
          ) : (
            "-"
          ),
      },
      {
        id: "source",
        header: "Asal Leads",
        size: 130,
        // Sumber lengkap sampai campaign, mis. "Meta Ads - Ads Desember 2026".
        accessorFn: (row) =>
          [row.source?.name, row.campaign?.name].filter(Boolean).join(" - ") || "-",
        cell: ({ getValue }) => (
          <span className="block break-words">{getValue() as string}</span>
        ),
      },
      {
        id: "assignedSales",
        header: "Assigned Sales",
        size: 125,
        accessorFn: (row) => row.assignedUser?.name || "-",
        cell: ({ row }) => (
          <span className="block break-words">
            {row.original.assignedUser?.name || "-"}
          </span>
        ),
      },
      {
        id: "lastUpdate",
        header: "Last Update",
        size: 90,
        accessorFn: (row) => getDaysSince(getLastUpdate(row)),
        cell: ({ row }) => (
          <span
            className="whitespace-nowrap font-semibold text-ink"
            title={formatLeadDate(getLastUpdate(row.original))}
          >
            {getDaysSince(getLastUpdate(row.original))} hari
          </span>
        ),
      },
      {
        id: "actions",
        header: () => <div className="text-center">Action</div>,
        size: 64,
        cell: ({ row }) => {
          const lead = row.original;
          return (
            <div className="flex justify-center">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-8"
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`Aksi Lead ${lead.customer.firstName}`}
                  >
                    <MoreVertical className="h-4 w-4 text-ink" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => router.push(`/leads/${lead.id}`)}>
                    {canUpdateLead ? "Lihat / Ubah Lead" : "Lihat Lead"}
                  </DropdownMenuItem>
                  {canDeleteLead && (
                    <DropdownMenuItem className="text-danger" onSelect={() => setLeadToArchive(lead)}>
                      Arsipkan Lead
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [canDeleteLead, canUpdateLead, router, setLeadToArchive, leadLastActivity],
  );

  const projectsQuery = useAllProjects({ isActive: true });
  const projectOptions = (projectsQuery.data?.data ?? []).map((project) => ({
    value: project.id,
    label: project.name,
  }));

  return (
    <SidebarProvider className="overflow-hidden lg:h-svh">
      <AppSidebar />
      <SidebarInset className="w-0 min-w-0 lg:min-h-0">
        <header className="hidden h-16 shrink-0 items-center gap-2 border-b px-4 md:flex">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 h-8 !self-center" />
          <div className="flex min-w-0 flex-1 items-center justify-between gap-4">
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold text-ink">Leads Management</h1>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled
                title="Import akan diaktifkan setelah kontrak data Lead lengkap."
              >
                <Upload className="mr-2 h-4 w-4" />
                Import Leads
              </Button>
              {canCreateLead && (
                <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
                  <DialogTrigger asChild>
                    <Button>
                      <Plus className="mr-2 h-4 w-4" />
                      Add Lead
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="grid h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-h-[860px] max-w-none grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden rounded-2xl border border-primary/30 bg-neutral-surface p-0 shadow-2xl sm:w-[calc(100vw-4rem)] sm:max-w-[1280px]">
                    <DialogHeader className="border-b border-primary/30 bg-[linear-gradient(110deg,#F7FAFF_0%,#FFFFFF_72%)] px-6 py-5 pr-14">
                      <div className="flex items-start gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-surface text-primary shadow-sm">
                          <UserRound className="size-5" />
                        </span>
                        <div>
                          <DialogTitle className="text-xl font-bold tracking-tight text-ink">
                            Add New Lead
                          </DialogTitle>
                          <DialogDescription className="mt-1 text-xs text-ink-tertiary">
                            Tambah data prospek baru ke dalam sistem CRM.
                          </DialogDescription>
                        </div>
                      </div>
                    </DialogHeader>
                    <AddLeadForm
                      onDone={() => setIsAddDialogOpen(false)}
                      onDealRequested={(lead) => {
                        setIsAddDialogOpen(false);
                        setLeadForNewDeal(lead);
                      }}
                    />
                  </DialogContent>
                </Dialog>
              )}
              {leadForNewDeal && (
                <AddDealDialog
                  pendingLead={leadForNewDeal}
                  onClose={() => setLeadForNewDeal(null)}
                  onCreated={() => setLeadForNewDeal(null)}
                />
              )}
            </div>
          </div>
        </header>

        <MobileRecordList
          title="Leads"
          addLabel="Tambah Lead"
          onAdd={canCreateLead ? () => setIsAddDialogOpen(true) : undefined}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari nama atau nomor HP"
          stages={stages}
          stageId={stageFilter === "all" ? undefined : stageFilter}
          onStageChange={(value) => setStageFilter(value ?? "all")}
          labels={leadLabels}
          labelId={prospectFilter === "all" ? undefined : prospectFilter}
          onLabelChange={(value) => setProspectFilter(value ?? "all")}
          items={mobileLeadItems}
          total={serverPagination?.meta.total ?? 0}
          isLoading={isLoading}
          isFetching={serverPagination?.isLoading}
          errorText={isError ? apiErrorMessage(error, "Gagal memuat data lead.") : undefined}
          onLoadMore={
            serverPagination && mobileLeadItems.length < serverPagination.meta.total && serverPagination.limit < 100
              ? () => serverPagination.onLimitChange(Math.min(serverPagination.limit + 10, 100))
              : undefined
          }
          emptyText="Belum ada lead yang cocok."
          onSelect={(item) => setQuickLeadId(item.id)}
        />

        <div className="hidden min-w-0 bg-neutral-surface p-3 md:block lg:flex-1 lg:overflow-hidden">
          <Tabs
            defaultValue="list"
            className="space-y-3 lg:flex lg:h-full lg:min-h-0 lg:flex-col"
          >
            <TabsList className="h-10 w-fit gap-0.5 overflow-hidden rounded-2xl border border-neutral-border bg-neutral-surface p-1 shadow-[0_1px_2px_rgba(16,24,40,0.06)]">
              <TabsTrigger
                value="list"
                className="h-8 gap-2 rounded-xl px-4 text-sm font-medium text-ink-tertiary transition-colors hover:text-ink-secondary data-[state=active]:bg-white data-[state=active]:font-semibold data-[state=active]:text-primary data-[state=active]:shadow-[0_1px_2px_rgba(16,24,40,0.08)]"
              >
                <List className="size-4" />
                List Leads
              </TabsTrigger>
              <TabsTrigger
                value="pipeline"
                className="h-8 gap-2 rounded-xl px-4 text-sm font-medium text-ink-tertiary transition-colors hover:text-ink-secondary data-[state=active]:bg-white data-[state=active]:font-semibold data-[state=active]:text-primary data-[state=active]:shadow-[0_1px_2px_rgba(16,24,40,0.08)]"
              >
                <Columns3 className="size-4" />
                Pipeline
              </TabsTrigger>
            </TabsList>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <KpiCard
                title="Total Leads"
                value={leadSummary?.totalLeads ?? 0}
                Icon={Users}
                className="border-blue-100 bg-blue-50/80"
                iconClassName="bg-blue-100 text-blue-600"
              />
              <KpiCard
                title="Lead Baru (30 hari)"
                value={leadSummary?.newLeads ?? 0}
                Icon={Sparkles}
                className="border-violet-100 bg-violet-50/80"
                iconClassName="bg-violet-100 text-violet-600"
              />
              <KpiCard
                title="Hot Leads"
                value={leadSummary?.hotLeads ?? 0}
                Icon={Flame}
                className="border-rose-100 bg-rose-50/80"
                iconClassName="bg-rose-100 text-rose-600"
              />
              <KpiCard
                title="Konversi ke Deal"
                value={leadSummary?.convertedLeads ?? 0}
                note={`${(leadSummary?.conversionRate ?? 0).toLocaleString("id-ID")}%`}
                Icon={Handshake}
                className="border-green-100 bg-green-50/80"
                iconClassName="bg-green-100 text-green-600"
              />
              <KpiCard
                title="Belum Follow Up (>7 hari)"
                value={leadSummary?.staleLeads ?? 0}
                Icon={Clock3}
                className="border-amber-100 bg-amber-50/80"
                iconClassName="bg-amber-100 text-amber-600"
              />
            </div>

            <TabsContent value="list" className="mt-0 lg:min-h-0 lg:flex-1">
              <Card className="gap-0 rounded-xl py-0 shadow-none lg:flex lg:h-full lg:min-h-0 lg:flex-col">
                <CardHeader className="px-4 pt-3 pb-2">
                  <CardTitle className="pb-1 text-lg font-semibold">
                    Leads Management
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 px-4 pb-3 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[minmax(200px,1.4fr)_repeat(6,minmax(130px,1fr))]">
                    <label className="space-y-1">
                      <span
                        aria-hidden="true"
                        className="invisible block text-xs font-medium"
                      >
                        Pencarian
                      </span>
                      <span className="relative block">
                        <span className="sr-only">Cari nama atau nomor HP</span>
                        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          value={search}
                          onChange={(event) => setSearch(event.target.value)}
                          placeholder="Cari nama atau nomor HP..."
                          className="h-9 pl-9 text-sm"
                        />
                      </span>
                    </label>
                    <label className="space-y-1">
                      <span className="block text-xs font-medium">Product</span>
                      <SearchableSelect
                        value={projectFilter === "all" ? undefined : projectFilter}
                        onChange={(value) => setProjectFilter(value ?? "all")}
                        placeholder="Semua Product"
                        options={projectOptions}
                        loading={projectsQuery.isLoading}
                        searchPlaceholder="Cari product..."
                        triggerClassName="h-9 text-sm"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block text-xs font-medium">
                        Tahapan Pipeline
                      </span>
                      <SearchableSelect
                        value={stageFilter === "all" ? undefined : stageFilter}
                        onChange={(value) => setStageFilter(value ?? "all")}
                        placeholder="Semua Tahapan"
                        options={stages.map((stage) => ({ value: stage.id, label: stage.name }))}
                        loading={pipelineStagesQuery.isLoading}
                        searchPlaceholder="Cari tahapan..."
                        triggerClassName="h-9 text-sm"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block text-xs font-medium">
                        Assigned Sales
                      </span>
                      <SearchableSelect
                        value={salesFilter === "all" ? undefined : salesFilter}
                        onChange={(value) => setSalesFilter(value ?? "all")}
                        placeholder="Semua Sales"
                        options={users.map((sales) => ({ value: sales.id, label: sales.name }))}
                        loading={false}
                        disabled={user?.role !== "owner"}
                        searchPlaceholder="Cari sales..."
                        triggerClassName="h-9 text-sm"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block text-xs font-medium">
                        Asal Leads
                      </span>
                      <SearchableSelect
                        value={sourceFilter === "all" ? undefined : sourceFilter}
                        onChange={(value) => setSourceFilter(value ?? "all")}
                        placeholder="Semua Sumber"
                        options={sources.map((source) => ({ value: source.id, label: source.name }))}
                        loading={false}
                        searchPlaceholder="Cari sumber..."
                        triggerClassName="h-9 text-sm"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block text-xs font-medium">Prospek</span>
                      <SearchableSelect
                        value={prospectFilter === "all" ? undefined : prospectFilter}
                        onChange={(value) => setProspectFilter(value ?? "all")}
                        placeholder="Semua Prospek"
                        options={leadLabels.map((label) => ({ value: label.id, label: label.name }))}
                        loading={leadLabelsQuery.isLoading}
                        searchPlaceholder="Cari prospek..."
                        triggerClassName="h-9 text-sm"
                      />
                    </label>
                    <div className="space-y-1">
                      <span className="block text-xs font-medium">Periode Leads</span>
                      {periodPicker}
                    </div>
                  </div>
                  <SidebarAwareLeadsTable>
                    {() => (
                      <DataTable
                        columns={columns}
                        data={leads}
                        isLoading={isLoading}
                        errorMessage={
                          isError
                            ? apiErrorMessage(error, "Gagal memuat daftar Lead. Coba muat ulang halaman.")
                            : undefined
                        }
                        serverPagination={serverPagination}
                        showColumnSelector={false}
                    tableHeaderClassName="text-slate-700"
                        className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-2"
                        tableContainerClassName="lg:min-h-0 lg:flex-1 [&_th]:!px-2 [&_td]:!px-2 [&_th]:!py-1.5 [&_td]:!py-1.5 [&_th]:!text-[11px] [&_td]:!text-[11px] [&_.lead-list-label]:!gap-1 [&_.lead-list-label]:!px-1.5 [&_.lead-list-label]:!py-0.5 [&_.lead-list-label]:!text-[10px]"
                        compact
                        useColumnSizing
                        fillAvailableWidth
                      />
                    )}
                  </SidebarAwareLeadsTable>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="pipeline" className="lg:min-h-0 lg:flex-1">
              <Card className="gap-0 rounded-xl py-0 shadow-none lg:flex lg:h-full lg:min-h-0 lg:flex-col">
                <CardHeader className="px-4 pt-3 pb-2">
                  <CardTitle className="pb-1 text-lg font-semibold">
                    Leads Pipeline
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-3 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
                  <LeadsPipelineTab
                    dateRange={pipelineDateRange}
                    periodFilter={periodPicker}
                  />
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
        <MobileQuickActionSheet
          item={quickItem}
          onOpenChange={(open) => !open && setQuickLeadId(null)}
          phone={quickLead?.customer?.phoneNumber}
          infos={[
            { label: "Tipe Rumah", value: quickLead?.productVariant?.name || "-" },
            { label: "Rentang Budget", value: quickLead?.budget ? formatRupiah(Number(quickLead.budget)) : "-" },
          ]}
          notes={quickLead?.needsNotes}
          lastActivity={leadLastActivity(quickLead)}
          stageLabel="Fase Leads"
          stages={stages}
          currentStageId={quickLead?.stageId}
          activityTypes={activityTypes.active}
          canUpdate={canUpdateLead}
          saving={quickSaving}
          onSave={saveQuickAction}
        />
        {leadStageMove.dialogs}
      </SidebarInset>

      <LeadArchiveDialog
        open={leadToArchive !== null}
        leadName={
          leadToArchive
            ? `${leadToArchive.customer.firstName} ${leadToArchive.customer.lastName || ""}`.trim()
            : undefined
        }
        isSubmitting={isArchiving}
        onOpenChange={(open) => {
          if (!open) setLeadToArchive(null);
        }}
        onSubmit={async ({ category, reason }) => {
          if (!leadToArchive) return;
          await archiveLead({ id: leadToArchive.id, category, reason });
          setLeadToArchive(null);
        }}
      />

    </SidebarProvider>
  );
}
