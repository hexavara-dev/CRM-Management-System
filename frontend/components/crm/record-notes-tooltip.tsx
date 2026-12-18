"use client";

import type { ReactNode } from "react";
import type { QuickLastActivity } from "@/components/crm/mobile-quick-action-sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const formatTime = (value: string) =>
  new Date(value).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/**
 * Hover pada sel (mis. Prospek) untuk melihat catatan & aktivitas terakhir Lead/Deal
 * tanpa membuka detailnya satu per satu.
 */
export function RecordNotesTooltip({
  notes,
  lastActivity,
  children,
}: {
  notes?: string | null;
  lastActivity?: QuickLastActivity | null;
  children: ReactNode;
}) {
  const note = notes?.trim();
  const activityNote = lastActivity?.note?.trim();
  return (
    <Tooltip delayDuration={200}>
      <TooltipTrigger asChild>
        <div className="w-fit max-w-full cursor-help">{children}</div>
      </TooltipTrigger>
      <TooltipContent side="right" align="start" className="block w-72 max-w-72 space-y-2 px-3 py-2.5 text-left">
        <div>
          <p className="text-[10px] font-semibold tracking-wide uppercase opacity-70">Catatan</p>
          <p className="whitespace-pre-line text-xs">{note || "Belum ada catatan"}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold tracking-wide uppercase opacity-70">Aktivitas Terakhir</p>
          {lastActivity ? (
            <>
              <p className="text-xs font-semibold">
                {lastActivity.label} · <span className="font-normal opacity-80">{formatTime(lastActivity.at)}</span>
              </p>
              {activityNote && <p className="line-clamp-4 whitespace-pre-line text-xs">{activityNote}</p>}
              {lastActivity.actorName && <p className="text-[10px] opacity-70">oleh {lastActivity.actorName}</p>}
            </>
          ) : (
            <p className="text-xs">Belum ada aktivitas</p>
          )}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}
