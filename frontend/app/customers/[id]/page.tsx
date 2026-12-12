"use client";

import { AppSidebar } from "@/components/Sidebar";
import { PageHeader } from "@/components/PageHeader";
import { InfoRow, SectionCard, SoftBadge } from "@/components/detail/detail-card";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { DataTable } from "@/components/ui/data-table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WhatsAppLink } from "@/components/ui/whatsapp-link";
import { useCustomerProfile } from "@/hooks/use-customers";
import { useLeadActivityTypeCatalog } from "@/hooks/use-lead-activity-types";
import { formatRupiah, formatRupiahCompact } from "@/lib/helper";
import type { Customer } from "@/types/customer";
import {
  CalendarDays,
  CircleDollarSign,
  Clock3,
  Handshake,
  Loader2,
  Mail,
  MapPin,
  Phone,
  UserRound,
  Users,
} from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo } from "react";

type CustomerLead = NonNullable<Customer["leads"]>[number];

const formatDate = (value?: string | null) =>
  value ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value)) : "—";
const formatDateTime = (value?: string | null) =>
  value ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "—";
const personName = (user?: { name?: string | null; email?: string } | null) => user?.name || user?.email || "—";

/** Label kode aktivitas sistem; aktivitas buatan user memakai nama dari konfigurasi Leads Activity. */
const SYSTEM_ACTIVITY_LABELS: Record<string, string> = {
  registration: "Registrasi",
  stage_changed: "Perubahan Fase",
  lost_requested: "Pengajuan Lost",
  lost_approved: "Lost Disetujui",
  lost_rejected: "Lost Ditolak",
  note: "Catatan",
  call: "Telepon",
  task: "Tugas",
};

function initials(customer: Customer) {
  return [customer.firstName, customer.lastName]
    .filter(Boolean)
    .map((part) => part!.trim()[0]?.toUpperCase())
    .join("")
    .slice(0, 2);
}

function StatTile({ label, value, title, icon: Icon, tone }: { label: string; value: string | number; title?: string; icon: typeof Users; tone: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-[#EAECF0] bg-white px-4 py-3" title={title}>
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${tone}`}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs text-[#667085]">{label}</p>
        <p className="truncate text-base font-bold text-[#101828]">{value}</p>
      </div>
    </div>
  );
}

export default function CustomerProfilePage() {
  const params = useParams<{ id: string }>();
  const { data: customer, isLoading, isError } = useCustomerProfile(params.id);
  const activityTypes = useLeadActivityTypeCatalog();

  const leads = useMemo(() => customer?.leads ?? [], [customer]);
  const deals = useMemo(() => leads.filter((lead) => lead.isDeal), [leads]);
  const dealValue = deals.reduce((sum, deal) => sum + Number(deal.amount ?? deal.expectedAmount ?? 0), 0);
  const wonDeals = deals.filter((deal) => deal.status?.isClosingStatus).length;

  // Gabungan aktivitas Lead & Deal milik Customer, terbaru di atas.
  const activities = useMemo(() => {
    if (!customer) return [];
    const label = (type: string) =>
      activityTypes.byId.get(type)?.name ?? SYSTEM_ACTIVITY_LABELS[type] ?? type.replaceAll("_", " ");
    return [
      ...(customer.leadActivities ?? []).map((activity) => ({ ...activity, scope: "Lead" as const, href: `/leads/${activity.leadId}` })),
      ...(customer.dealActivities ?? []).map((activity) => ({ ...activity, scope: "Deal" as const, href: `/deals/${activity.dealId}` })),
    ]
      .map((activity) => ({
        id: activity.id,
        scope: activity.scope,
        href: activity.href,
        label: label(activity.activityType),
        note: activity.notes?.[0]?.content,
        actor: (activity as { actor?: { name?: string | null; email?: string } | null }).actor,
        date: ("activityDate" in activity && activity.activityDate) || activity.createdAt,
      }))
      .sort((a, b) => +new Date(b.date) - +new Date(a.date))
      .slice(0, 10);
  }, [customer, activityTypes.byId]);

  return (
    <SidebarProvider className="overflow-hidden lg:h-svh">
      <AppSidebar />
      <SidebarInset className="min-w-0 bg-[#F9FAFB] lg:min-h-0">
        <PageHeader title="Detail Customer" breadcrumbs={["Customers", "Detail Customer"]} />
        {isLoading ? (
          <div className="flex flex-1 items-center justify-center gap-2 py-24 text-sm text-[#667085]">
            <Loader2 className="size-4 animate-spin" /> Memuat profil Customer...
          </div>
        ) : isError || !customer ? (
          <div className="flex flex-1 items-center justify-center py-24 text-sm text-[#667085]">Customer tidak ditemukan.</div>
        ) : (
          // Area gulir tunggal; isi minimal setinggi layar agar pagination tabel berada di bawah.
          <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex min-h-full w-full max-w-7xl flex-col gap-4 p-4 lg:p-6">
            <header className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center gap-4">
                <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-[#EFF8FF] text-lg font-bold text-[#1570EF]">
                  {initials(customer) || <UserRound className="size-6" />}
                </span>
                <div className="min-w-0 flex-1">
                  <h1 className="truncate text-xl font-bold text-[#101828]">
                    {[customer.salutation, customer.firstName, customer.lastName].filter(Boolean).join(" ")}
                  </h1>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#667085]">
                    <span className="flex items-center gap-1.5"><Phone className="size-3.5" /><WhatsAppLink phone={customer.phoneNumber} /></span>
                    {customer.email && <span className="flex items-center gap-1.5"><Mail className="size-3.5" />{customer.email}</span>}
                    <span className="flex items-center gap-1.5"><CalendarDays className="size-3.5" />Customer sejak {formatDate(customer.createdAt)}</span>
                  </div>
                </div>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <StatTile label="Total Leads" value={leads.length} icon={Users} tone="bg-[#EFF8FF] text-[#1570EF]" />
                <StatTile label="Total Deals" value={deals.length} icon={Handshake} tone="bg-[#F4F3FF] text-[#5925DC]" />
                <StatTile label="Deal Won" value={wonDeals} icon={CircleDollarSign} tone="bg-[#ECFDF3] text-[#027A48]" />
                <StatTile label="Nilai Deal" value={dealValue ? formatRupiahCompact(dealValue) : "—"} title={formatRupiah(dealValue)} icon={CircleDollarSign} tone="bg-[#FFF6ED] text-[#C4320A]" />
              </div>
            </header>

            <Tabs defaultValue="overview" className="flex flex-1 flex-col">
              <TabsList variant="line" className="mb-3 bg-transparent">
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="leads">Leads ({leads.length})</TabsTrigger>
                <TabsTrigger value="deals">Deals ({deals.length})</TabsTrigger>
              </TabsList>

              <TabsContent value="overview" className="grid items-start gap-4 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-5">
                  <SectionCard title="Informasi Kontak" icon={UserRound}>
                    <InfoRow label="Nama Lengkap" icon={UserRound}>{[customer.firstName, customer.lastName].filter(Boolean).join(" ")}</InfoRow>
                    <InfoRow label="No. HP" icon={Phone}>{customer.phoneNumber && <WhatsAppLink phone={customer.phoneNumber} />}</InfoRow>
                    <InfoRow label="Email" icon={Mail}>{customer.email}</InfoRow>
                    <InfoRow label="Jenis Kelamin" icon={UserRound}>{customer.gender}</InfoRow>
                    <InfoRow label="Lokasi" icon={MapPin}>{customer.location}</InfoRow>
                  </SectionCard>
                </div>
                <SectionCard title="Aktivitas Terakhir" icon={Clock3} className="lg:col-span-7">
                  {activities.length === 0 ? (
                    <p className="py-8 text-center text-sm text-[#667085]">Belum ada aktivitas untuk Customer ini.</p>
                  ) : (
                    <ol className="relative space-y-3 pl-6 before:absolute before:inset-y-1 before:left-2 before:w-px before:bg-[#EAECF0]">
                      {activities.map((activity) => (
                        <li key={`${activity.scope}-${activity.id}`} className="relative">
                          <span className="absolute top-1.5 -left-[1.15rem] size-2.5 rounded-full border-2 border-white bg-[#1570EF] ring-1 ring-[#B2DDFF]" />
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-[#101828]">{activity.label}</span>
                            <Link href={activity.href} className="hover:underline">
                              <SoftBadge tone={activity.scope === "Deal" ? "green" : "blue"}>{activity.scope}</SoftBadge>
                            </Link>
                            <span className="ml-auto text-xs text-[#667085]">{formatDateTime(activity.date)}</span>
                          </div>
                          {activity.note && <p className="mt-0.5 line-clamp-2 text-sm text-[#475467]">{activity.note}</p>}
                          <p className="mt-0.5 text-xs text-[#98A2B3]">oleh {personName(activity.actor)}</p>
                        </li>
                      ))}
                    </ol>
                  )}
                </SectionCard>
              </TabsContent>

              <TabsContent value="leads" className="flex-1 flex-col data-[state=active]:flex">
                <DataTable columns={leadColumns} data={leads} showColumnSelector={false} className="flex flex-1 flex-col gap-2" tableContainerClassName="flex-1" />
              </TabsContent>

              <TabsContent value="deals" className="flex-1 flex-col data-[state=active]:flex">
                <DataTable columns={dealColumns} data={deals} showColumnSelector={false} className="flex flex-1 flex-col gap-2" tableContainerClassName="flex-1" />
              </TabsContent>
            </Tabs>
          </div>
          </div>
        )}
      </SidebarInset>
    </SidebarProvider>
  );
}

const detailLink = (href: string, content: React.ReactNode, className = "") => (
  <Link href={href} className={`block truncate hover:text-[#0B63F6] hover:underline ${className}`}>{content}</Link>
);

/** Kolom tab Leads: semua Lead milik Customer, termasuk yang sudah menjadi Deal. */
const leadColumns: ColumnDef<CustomerLead>[] = [
  { id: "createdAt", header: "Tanggal Masuk", cell: ({ row }) => detailLink(`/leads/${row.original.id}`, formatDate(row.original.createdAt), "font-medium text-[#101828]") },
  { id: "source", header: "Sumber", cell: ({ row }) => row.original.source?.name || "—" },
  { id: "stage", header: "Fase", cell: ({ row }) => <SoftBadge>{row.original.stage?.name || row.original.status?.name || "—"}</SoftBadge> },
  { id: "sales", header: "Sales", cell: ({ row }) => personName(row.original.assignedUser) },
  {
    id: "state",
    header: "Keterangan",
    cell: ({ row }) => row.original.isDeal ? <SoftBadge tone="green">Sudah menjadi Deal</SoftBadge> : <span className="text-[#98A2B3]">Lead aktif</span>,
  },
];

/** Kolom tab Deals. */
const dealColumns: ColumnDef<CustomerLead>[] = [
  { id: "refCode", header: "No. Deal", cell: ({ row }) => detailLink(`/deals/${row.original.id}`, row.original.refCode || "Deal", "font-medium text-[#101828]") },
  {
    id: "amount",
    header: "Nilai Deal",
    cell: ({ row }) => {
      const value = Number(row.original.amount ?? row.original.expectedAmount ?? 0);
      return <span className="whitespace-nowrap" title={formatRupiah(value)}>{value ? formatRupiahCompact(value) : "—"}</span>;
    },
  },
  { id: "stage", header: "Fase", cell: ({ row }) => <SoftBadge>{row.original.stage?.name || "—"}</SoftBadge> },
  {
    id: "status",
    header: "Status",
    cell: ({ row }) => {
      const status = row.original.status;
      return <SoftBadge tone={status?.isClosingStatus ? "green" : status?.isFailedStatus ? "red" : "gray"}>{status?.name || "—"}</SoftBadge>;
    },
  },
  { id: "sales", header: "Sales", cell: ({ row }) => personName(row.original.assignedUser) },
  { id: "dealDate", header: "Tanggal Deal", cell: ({ row }) => <span className="whitespace-nowrap">{formatDate(row.original.dealCreatedAt ?? row.original.convertedDate ?? row.original.createdAt)}</span> },
];
