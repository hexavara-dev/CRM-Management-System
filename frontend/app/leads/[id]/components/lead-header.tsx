"use client";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import type { Lead } from "@/types/lead";
import { Archive, CalendarDays, Edit, TrendingUp } from "lucide-react";
import Link from "next/link";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { LabelBadge } from "@/app/crm-configuration/leads-label/label-icons";
import { useAuth } from "@/components/auth/auth-provider";
import { hasPermission } from "@/lib/permissions";

interface LeadHeaderProps {
  lead: Lead;
  onEditClick?: () => void;
  onScheduleSurveyClick?: () => void;
  onConvertClick?: () => void;
  onArchiveClick?: () => void;
}

export function LeadHeader({ lead, onEditClick, onScheduleSurveyClick, onConvertClick, onArchiveClick }: LeadHeaderProps) {
  const { user } = useAuth();
  const canUpdateLead = hasPermission(user, "leads.update");
  const canConvertLead = canUpdateLead && hasPermission(user, "deals.create");
  const canDeleteLead = hasPermission(user, "leads.delete");
  const fullName = `${lead.customer.firstName} ${lead.customer.lastName || ""}`.trim();
  const initials = `${lead.customer.firstName.charAt(0)}${lead.customer.lastName?.charAt(0) || ""}`.toUpperCase();
  const createdAt = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(new Date(lead.createdAt));

  return (
    <header className="shrink-0 border-b bg-white px-4 py-3">
      <div className="mb-3 flex items-center gap-2 text-xs text-ink-secondary">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mr-2 h-8 !self-center" />
        <Breadcrumb><BreadcrumbList className="text-xs"><BreadcrumbItem>Leads Management</BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbLink asChild><Link href="/leads">Leads</Link></BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>Detail Lead</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb>
      </div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar className="size-11 border border-neutral-border"><AvatarFallback className="bg-primary-surface font-semibold text-primary">{initials}</AvatarFallback></Avatar>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><h1 className="truncate text-lg font-bold text-ink">{fullName}</h1>{lead.labels?.map((label) => <LabelBadge key={label.id} name={label.name} color={label.color} icon={label.icon} />)}</div>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-secondary"><CalendarDays className="size-3.5" /> Dibuat: {createdAt}</p>
          </div>
        </div>
        <div className="flex min-w-0 shrink-0 flex-wrap items-center justify-end gap-2">
          {canUpdateLead && <Button type="button" variant="outline" className="border-primary text-primary hover:bg-primary-surface hover:text-primary" onClick={onScheduleSurveyClick} title="Jadwalkan survey"><CalendarDays className="size-4" /> Jadwalkan Survey</Button>}
          {canConvertLead && <Button type="button" className="bg-success hover:bg-success-hover" onClick={onConvertClick} disabled={lead.converted} title={lead.converted ? "Lead ini sudah menjadi Deal" : "Convert Lead menjadi Deal"}><TrendingUp className="size-4" />{lead.converted ? "Sudah menjadi Deal" : "Convert to Deals"}</Button>}
          {canDeleteLead && <Button type="button" variant="outline" className="border-danger text-danger hover:bg-danger-bg hover:text-danger" onClick={onArchiveClick} title="Arsipkan Lead ini"><Archive className="size-4" /> Arsipkan Leads</Button>}
          {canUpdateLead && <Button type="button" variant="outline" size="icon" aria-label="Edit Lead" title="Edit Lead" onClick={onEditClick}><Edit className="size-4" /></Button>}
        </div>
      </div>
    </header>
  );
}
