"use client";

import { AttachmentsTab } from "@/app/leads/[id]/components/tabs/attachments-tab";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Attachment } from "@/lib/data";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

const TABS = ["overview", "activities", "documents"] as const;

/** Tab detail Deal; gaya dan perilaku sama dengan tab detail Lead (tab aktif tersimpan di URL). */
export function DealTabs({
  summary,
  overview,
  activities,
  attachments,
  activityCount,
}: {
  /** Strip ringkasan di atas tab. */
  summary?: React.ReactNode;
  /** Menerima fungsi untuk berpindah tab, mis. dari "Lihat Semua" Dokumen Penting. */
  overview: (openTab: (tab: string) => void) => React.ReactNode;
  /** Tab Aktivitas; menerima fungsi untuk berpindah tab. */
  activities: (openTab: (tab: string) => void) => React.ReactNode;
  attachments: Attachment[];
  activityCount: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requested = searchParams.get("tab") ?? "";
  const active = (TABS as readonly string[]).includes(requested) ? requested : "overview";
  const openTab = useCallback(
    (value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value === "overview") params.delete("tab");
      else params.set("tab", value);
      router.replace(params.size ? `${pathname}?${params}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  return (
    <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-neutral-surface p-4">
      <div className="mx-auto flex min-h-full min-w-0 max-w-[1500px] flex-col space-y-3">
        {summary}
        <Tabs value={active} onValueChange={openTab} className="flex-1 space-y-3">
          <TabsList variant="line" className="h-11 gap-6 border-b px-2">
            <TabsTrigger value="overview" className="px-1">Ringkasan</TabsTrigger>
            <TabsTrigger value="activities" className="px-1">
              Aktivitas <Badge variant="secondary" className="ml-1 rounded-full px-1.5">{activityCount}</Badge>
            </TabsTrigger>
            <TabsTrigger value="documents" className="px-1">
              Dokumen <Badge variant="secondary" className="ml-1 rounded-full px-1.5">{attachments.length}</Badge>
            </TabsTrigger>
          </TabsList>
          <TabsContent value="overview" className="mt-0">{overview(openTab)}</TabsContent>
          <TabsContent value="activities" className="mt-0">{activities(openTab)}</TabsContent>
          <TabsContent value="documents" className="mt-0 flex-1 flex-col data-[state=active]:flex">
            <AttachmentsTab attachments={attachments} entityLabel="deal" />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
