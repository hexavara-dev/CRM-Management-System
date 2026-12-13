import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import type { Activity, Attachment } from "@/lib/data";
import { formatDateTime } from "@/lib/helper";
import { cn } from "@/lib/utils";
import {
  ArrowRightLeft,
  BadgeCheck,
  Calendar,
  Clock,
  ChevronDown,
  FileText,
  Mail,
  MapPin,
  MessageSquare,
  PhoneCall,
  Paperclip,
  Timer,
  TrendingUp,
  UserRound,
} from "lucide-react";

const activityTypeIcons = {
  call: PhoneCall,
  email: Mail,
  comment: MessageSquare,
  meeting: Calendar,
  note: FileText,
  conversion: ArrowRightLeft,
  stage_changed: TrendingUp,
  lost_requested: Clock,
  lost_approved: BadgeCheck,
  lost_rejected: BadgeCheck,
  follow_up: Timer,
  task: Timer,
  penawaran: FileText,
  visit: MapPin,
  survey: MapPin,
  registration: UserRound,
};

const activityTypeColors = {
  call: "bg-blue-100 text-blue-600",
  email: "bg-purple-100 text-purple-600",
  comment: "bg-amber-100 text-amber-600",
  meeting: "bg-green-100 text-green-600",
  note: "bg-gray-100 text-gray-600",
  conversion: "bg-violet-100 text-violet-600",
  stage_changed: "bg-blue-100 text-blue-600",
  lost_requested: "bg-orange-100 text-orange-600",
  lost_approved: "bg-red-100 text-red-600",
  lost_rejected: "bg-slate-100 text-slate-600",
  follow_up: "bg-cyan-100 text-cyan-600",
  task: "bg-cyan-100 text-cyan-600",
  penawaran: "bg-purple-100 text-purple-600",
  visit: "bg-green-100 text-green-600",
  survey: "bg-green-100 text-green-600",
  registration: "bg-blue-100 text-blue-600",
};

const activityTypeLabels: Record<string, string> = {
  call: "Panggilan",
  email: "Email",
  comment: "Komentar",
  meeting: "Pertemuan",
  note: "Catatan",
  follow_up: "Follow Up",
  conversion: "Konversi Lead",
  stage_changed: "Perubahan Fase",
  lost_requested: "Pengajuan Lost",
  lost_approved: "Deal Lost disetujui",
  lost_rejected: "Pengajuan Lost ditolak",
  task: "Follow Up",
  penawaran: "Penawaran",
  visit: "Visit / Survey",
  survey: "Visit / Survey",
  registration: "Registrasi",
};

interface ActivityTimelineTabProps {
  activities: Activity[];
  attachments?: Attachment[];
  entityLabel?: string;
  showHeader?: boolean;
}

export function ActivityTimelineTab({
  activities,
  attachments = [],
  entityLabel = "lead",
  showHeader = true,
}: ActivityTimelineTabProps) {
  const visibleActivities = activities
    .filter((activity) => activity.type !== "deal_created")
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

  const entityTitle = entityLabel.toLowerCase() === "deal" ? "Deal" : "Lead";

  return (
    <div className={cn("w-full", showHeader ? "space-y-6" : "space-y-3")}>
      {showHeader && (
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-foreground">
              Aktivitas {entityTitle}
            </h2>
            <p className="text-sm text-muted-foreground">
              Riwayat interaksi dan perubahan penting pada {entityLabel} ini.
            </p>
          </div>
          <span className="text-xs text-muted-foreground">
            {visibleActivities.length} aktivitas
          </span>
        </div>
      )}

      {visibleActivities.length === 0 ? (
        <Empty className="py-20">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Clock className="size-4" />
            </EmptyMedia>
            <EmptyTitle>Belum ada aktivitas</EmptyTitle>
            <EmptyDescription>
              Interaksi dan perubahan {entityTitle} akan tampil di sini.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="relative space-y-3 pl-8 before:absolute before:inset-y-2 before:left-3.5 before:w-px before:bg-border">
          {visibleActivities.map((activity, index) => {
            const Icon = activity.display?.Icon ?? (activityTypeIcons[activity.type as keyof typeof activityTypeIcons] || Timer);
            const color = activityTypeColors[activity.type as keyof typeof activityTypeColors] || "bg-slate-100 text-slate-600";
            const label = activity.display?.label ?? (activityTypeLabels[activity.type] || activity.type.replaceAll("_", " "));
            const description = activity.description
              .replace(/^Lead converted to deal:/i, "Lead dikonversi menjadi Deal:")
              .replace(/^Deal dibuat dari Lead\.?$/i, "Lead dikonversi menjadi Deal.");
            const activityAttachments = attachments.filter(
              (attachment) =>
                attachment.leadActivityId === activity.id ||
                attachment.dealActivityId === activity.id,
            );
            return (
              <div key={activity.id} className="relative">
                <div
                  className={cn(
                    "absolute -left-8 top-3 z-10 flex size-7 items-center justify-center rounded-full border-4 border-neutral-surface",
                    color,
                  )}
                  style={activity.display ? { color: activity.display.color, backgroundColor: activity.display.bg } : undefined}
                >
                  <Icon className="size-3.5" />
                </div>
                <details
                  className="group rounded-xl border border-border/80 bg-background shadow-sm open:shadow-md"
                  open={index === 0}
                >
                  <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 outline-none marker:hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <span className="text-sm font-semibold text-foreground">
                          {label}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {formatDateTime(activity.createdAt)}
                        </span>
                      </div>
                    </div>
                    <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="border-t border-border/70 px-4 pb-4 pt-3">
                    <p className="text-sm leading-6 text-muted-foreground">
                      {description}
                    </p>
                    {activity.type === "conversion" && (
                      <span className="mt-3 inline-flex rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-medium text-violet-700">
                        Riwayat dari Lead
                      </span>
                    )}
                    {activityAttachments.length > 0 && (
                      <div className="mt-3 border-t border-dashed border-border/70 pt-3">
                        <p className="mb-2 text-xs font-semibold text-muted-foreground">
                          File terlampir ({activityAttachments.length})
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {activityAttachments.map((attachment) => (
                            <a
                              key={attachment.id}
                              href={attachment.fileUrl}
                              target="_blank"
                              rel="noreferrer"
                              title={`Buka ${attachment.name}`}
                              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <Paperclip className="size-3.5 shrink-0" />
                              <span className="max-w-56 truncate">
                                {attachment.name}
                              </span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </details>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
