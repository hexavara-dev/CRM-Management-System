"use client";

import { ActivityTimelineTab } from "@/app/leads/[id]/components/tabs/activity-timeline-tab";
import { AttachmentsTab } from "@/app/leads/[id]/components/tabs/attachments-tab";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Activity, Attachment } from "@/lib/data";
import { useState } from "react";

type AttachmentFormData = { name: string; file: FileList };

export function DealTabs({
  overview,
  activities,
  attachments,
  onAddAttachment,
}: {
  /** Menerima fungsi untuk berpindah tab, mis. dari "Lihat Semua" Dokumen Penting. */
  overview: (openTab: (tab: string) => void) => React.ReactNode;
  activities: Activity[];
  attachments: Attachment[];
  onAddAttachment: (data: AttachmentFormData) => void;
}) {
  const [tab, setTab] = useState("overview");
  return (
    <Tabs
      value={tab}
      onValueChange={setTab}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="sticky top-0 z-10 border-b border-[#EAECF0] bg-white/95 px-4 backdrop-blur sm:px-6">
        <TabsList
          variant="line"
          className="h-14 justify-start gap-6 bg-transparent"
        >
          <TabsTrigger value="overview" className="px-0 text-sm text-muted-foreground data-[state=active]:font-semibold data-[state=active]:text-foreground">
            Ringkasan
          </TabsTrigger>
          <TabsTrigger value="activities" className="px-0 text-sm text-muted-foreground data-[state=active]:font-semibold data-[state=active]:text-foreground">
            Aktivitas
          </TabsTrigger>
          <TabsTrigger value="documents" className="px-0 text-sm text-muted-foreground data-[state=active]:font-semibold data-[state=active]:text-foreground">
            Dokumen
            {attachments.length > 0 && (
              <Badge
                variant="secondary"
                className="ml-1.5 h-5 rounded-full px-1.5 text-[10px]"
              >
                {attachments.length}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto bg-[#F9FAFB]">
        <TabsContent value="overview" className="m-0">
          {overview(setTab)}
        </TabsContent>
        <TabsContent value="activities" className="m-0 p-6">
          <ActivityTimelineTab
            activities={activities}
            attachments={attachments}
            entityLabel="deal"
          />
        </TabsContent>
        <TabsContent value="documents" className="m-0 p-6">
          <AttachmentsTab
            attachments={attachments}
            onAddAttachment={onAddAttachment}
            entityLabel="deal"
          />
        </TabsContent>
      </div>
    </Tabs>
  );
}
