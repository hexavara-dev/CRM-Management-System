"use client";

import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { PipelineStage } from "@/hooks/use-pipeline-stages";
import type { Activity, Attachment } from "@/lib/data";
import type { Lead } from "@/types/lead";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { ActivityTimelineTab } from "./tabs/activity-timeline-tab";
import { AttachmentsTab } from "./tabs/attachments-tab";
import { OverviewTab } from "./tabs/overview-tab";
import { VisitTab } from "./tabs/visit-tab";

export function LeadTabs({ lead, stages, attachments, onAddActivity }: {
  lead: Lead;
  stages: PipelineStage[];
  attachments: Attachment[];
  onAddActivity: (data: { type: string; description: string; activityDate: string }) => Promise<{ id?: string } | void>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const active = ["overview", "activities", "visits", "documents"].includes(searchParams.get("tab") || "") ? searchParams.get("tab")! : "overview";
  const change = useCallback((value: string) => { const params = new URLSearchParams(searchParams.toString()); if (value === "overview") params.delete("tab"); else params.set("tab", value); router.replace(params.size ? `${pathname}?${params}` : pathname, { scroll: false }); }, [pathname, router, searchParams]);
  const activities: Activity[] = (lead.activities ?? []).map((activity) => {
    const normalized = activity.activityType.toLowerCase().replaceAll("-", "_");
    const type = normalized.includes("follow") || normalized === "task"
      ? "follow_up"
      : normalized.includes("call")
        ? "call"
        : normalized.includes("email")
          ? "email"
          : normalized.includes("visit") || normalized.includes("survey")
            ? "visit"
            : normalized.includes("meeting")
              ? "meeting"
              : normalized.includes("penawaran") || normalized.includes("proposal")
                ? "penawaran"
                : normalized === "conversion"
                  ? "conversion"
                  : normalized === "note"
                    ? "note"
                    : "comment";
    const description = activity.notes?.[0]?.content
      || activity.tasks?.[0]?.description
      || activity.tasks?.[0]?.title
      || activity.callLogs?.[0]?.description
      || activity.callLogs?.[0]?.title
      || activity.activityType;
    return {
      id: activity.id,
      type,
      description,
      entityType: "lead",
      entityId: lead.id,
      createdAt: new Date(activity.activityDate ?? activity.createdAt),
    };
  });

  return <Tabs value={active} onValueChange={change} className="space-y-3">
    <TabsList variant="line" className="h-11 gap-6 border-b px-2">
      <TabsTrigger value="overview" className="px-1">Overview</TabsTrigger>
      <TabsTrigger value="activities" className="px-1">Activities <Badge variant="secondary" className="ml-1 rounded-full px-1.5">{lead.activities?.length ?? 0}</Badge></TabsTrigger>
      <TabsTrigger value="visits" className="px-1">Visit Schedule <Badge variant="secondary" className="ml-1 rounded-full px-1.5">{lead.viewings?.length ?? 0}</Badge></TabsTrigger>
      <TabsTrigger value="documents" className="px-1">Documents <Badge variant="secondary" className="ml-1 rounded-full px-1.5">{attachments.length}</Badge></TabsTrigger>
    </TabsList>
    <TabsContent value="overview" className="mt-0"><OverviewTab lead={lead} stages={stages} /></TabsContent>
    <TabsContent value="activities" className="mt-0 p-6"><ActivityTimelineTab activities={activities} attachments={attachments} entityLabel="lead" /></TabsContent>
    <TabsContent value="visits" className="mt-0"><VisitTab viewings={lead.viewings} /></TabsContent>
    <TabsContent value="documents" className="mt-0"><AttachmentsTab attachments={attachments} entityLabel="Lead" /></TabsContent>
  </Tabs>;
}
