"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { FormFileUpload } from "@/components/ui/form-file-upload";
import { FormTextarea } from "@/components/ui/form-textarea";
import { DataTable } from "@/components/ui/data-table";
import { useViewings } from "@/hooks/use-viewings";
import { formatDate } from "@/lib/helper";
import { formatViewingTimeRange, getViewingProjectName, getViewingSalesName } from "@/lib/viewing-display";
import { useAuth } from "@/components/auth/auth-provider";
import { hasPermission } from "@/lib/permissions";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { ColumnDef } from "@tanstack/react-table";
import { Viewing } from "@/types/viewing";
import {
  CalendarCheck,
  MoreVertical,
  Plus,
  UploadCloud,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";

type EvidenceFormData = {
  file: FileList | null;
  notes: string;
};

type FailFormData = {
  reason: string;
};

function isViewingClosed(viewing: Viewing) {
  return Boolean(
    viewing.status?.isClosingStatus || viewing.status?.isFailedStatus,
  );
}

interface VisitTabProps {
  viewings?: Viewing[];
  /** Membuka dialog Tambah Visit; tombol hanya tampil bila user boleh mengubah Lead. */
  onAddVisit?: () => void;
}

export function VisitTab({ viewings = [], onAddVisit }: VisitTabProps) {
  const { user } = useAuth();
  const canAddVisit = Boolean(onAddVisit) && hasPermission(user, "leads.update");
  const { uploadEvidence, failViewing, isUploadingEvidence, isFailing } =
    useViewings({ enabled: false });
  const isLoading = false;

  const [selectedViewing, setSelectedViewing] = useState<Viewing | null>(null);
  const [isEvidenceDialogOpen, setIsEvidenceDialogOpen] = useState(false);
  const [isFailDialogOpen, setIsFailDialogOpen] = useState(false);

  const evidenceForm = useForm<EvidenceFormData>({
    defaultValues: { file: null, notes: "" },
  });

  const failForm = useForm<FailFormData>({
    defaultValues: { reason: "" },
  });

  const leadViewings = useMemo(
    () =>
      [...viewings].sort(
        (a, b) =>
          new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime(),
      ),
    [viewings],
  );

  const columns = useMemo<ColumnDef<Viewing>[]>(
    () => [
      {
        id: "scheduledAt",
        header: "Tanggal Visit",
        cell: ({ row }) => (
          <span className="flex items-center gap-2 whitespace-nowrap font-medium">
            <CalendarCheck className="size-4 text-muted-foreground" />
            {formatDate(new Date(row.original.scheduledAt))}
          </span>
        ),
      },
      { id: "time", header: "Waktu", cell: ({ row }) => <span className="whitespace-nowrap">{formatViewingTimeRange(row.original)}</span> },
      {
        id: "project",
        header: "Project",
        cell: ({ row }) => <span className="block max-w-40 truncate" title={getViewingProjectName(row.original)}>{getViewingProjectName(row.original)}</span>,
      },
      {
        id: "unit",
        header: "Unit",
        cell: ({ row }) => {
          const unit = row.original.unit;
          const label = unit ? `${unit.code}${unit.name ? ` - ${unit.name}` : ""}` : "-";
          return <span className="block max-w-44 truncate" title={label}>{label}</span>;
        },
      },
      { id: "actor", header: "Sales", cell: ({ row }) => <span className="whitespace-nowrap">{getViewingSalesName(row.original)}</span> },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) =>
          row.original.status?.name ? (
            <Badge colorHex={row.original.status.color}>{row.original.status.name}</Badge>
          ) : (
            <span className="text-muted-foreground">-</span>
          ),
      },
      {
        id: "notes",
        header: "Catatan",
        cell: ({ row }) => (
          <span className="block max-w-56 truncate text-muted-foreground" title={row.original.notes ?? undefined}>
            {row.original.notes || "-"}
          </span>
        ),
      },
      {
        id: "actions",
        header: () => <span className="block text-center">Aksi</span>,
        cell: ({ row }) => {
          const viewing = row.original;
          // Visit selesai/gagal tidak bisa diproses lagi; statusnya sudah tampil di kolom Status.
          if (isViewingClosed(viewing)) return <span className="block text-center text-muted-foreground">-</span>;
          return (
            <div className="text-center">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="ghost" size="icon" className="size-7" aria-label="Aksi visit">
                    <MoreVertical className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => openEvidenceDialog(viewing)}>
                    <UploadCloud className="size-4" />
                    Upload Bukti
                  </DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onSelect={() => openFailDialog(viewing)}>
                    <XCircle className="size-4" />
                    Tandai Gagal
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    // openEvidenceDialog/openFailDialog hanya memakai setter state dan form yang stabil.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const openEvidenceDialog = (viewing: Viewing) => {
    setSelectedViewing(viewing);
    evidenceForm.reset({ file: null, notes: viewing.notes || "" });
    setIsEvidenceDialogOpen(true);
  };

  const openFailDialog = (viewing: Viewing) => {
    setSelectedViewing(viewing);
    failForm.reset({ reason: "" });
    setIsFailDialogOpen(true);
  };

  const handleSubmitEvidence = async (data: EvidenceFormData) => {
    if (!selectedViewing || !data.file || !data.file[0]) return;

    try {
      await uploadEvidence({
        id: selectedViewing.id,
        file: data.file[0],
        notes: data.notes || undefined,
      });
      setIsEvidenceDialogOpen(false);
      setSelectedViewing(null);
      evidenceForm.reset();
    } catch (error) {
      console.error("Failed to upload visit evidence:", error);
    }
  };

  const handleSubmitFail = async (data: FailFormData) => {
    if (!selectedViewing) return;

    try {
      await failViewing({
        id: selectedViewing.id,
        reason: data.reason || undefined,
      });
      setIsFailDialogOpen(false);
      setSelectedViewing(null);
      failForm.reset();
    } catch (error) {
      console.error("Failed to mark visit as failed:", error);
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Jadwal Visit</h2>
          <p className="text-sm text-muted-foreground">
            Jadwal survey dan presentasi untuk Lead ini. Visit ditandai selesai setelah bukti diunggah.
          </p>
        </div>
        {canAddVisit && (
          <Button type="button" className="bg-blue-600 text-white hover:bg-blue-700" onClick={onAddVisit}>
            <Plus className="size-4" />
            Tambah Visit
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="rounded-lg border border-dashed p-6 text-center text-sm text-slate-500">
          Loading visits...
        </div>
      ) : leadViewings.length === 0 ? (
        <Empty className="py-20">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CalendarCheck className="size-4" />
            </EmptyMedia>
            <EmptyTitle>Belum ada jadwal visit</EmptyTitle>
            <EmptyDescription>
              Tambah jadwal visit dari halaman Visit Schedule.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <DataTable
          columns={columns}
          data={leadViewings}
          showColumnSelector={false}
          className="flex flex-1 flex-col gap-2"
          tableContainerClassName="flex-1 [&_th]:!px-2.5 [&_td]:!px-2.5 [&_td]:!py-2 [&_th]:!text-[11px] [&_td]:!text-xs"
        />
      )}

      <Dialog
        open={isEvidenceDialogOpen}
        onOpenChange={(open) => {
          setIsEvidenceDialogOpen(open);
          if (!open) {
            setSelectedViewing(null);
            evidenceForm.reset();
          }
        }}
      >
        <DialogContent className="min-w-2xl">
          <DialogHeader>
            <DialogTitle>Upload Bukti Visit</DialogTitle>
            <DialogDescription>
              Upload bukti kunjungan. Setelah diunggah, status visit otomatis
              menjadi &quot;sudah visit&quot;.
            </DialogDescription>
          </DialogHeader>
          <FormProvider {...evidenceForm}>
            <form
              onSubmit={evidenceForm.handleSubmit(handleSubmitEvidence)}
              className="grid gap-4 py-2"
            >
              <FormFileUpload
                name="file"
                label="File Bukti"
                validation={{ required: "File wajib diunggah" }}
                helperText="PDF, JPG, atau PNG."
                accept=".pdf,.jpg,.jpeg,.png"
              />
              <FormTextarea
                name="notes"
                label="Catatan (Opsional)"
                placeholder="Catatan tambahan tentang visit..."
                rows={3}
              />
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsEvidenceDialogOpen(false)}
                  disabled={isUploadingEvidence}
                >
                  Batal
                </Button>
                <Button type="submit" disabled={isUploadingEvidence}>
                  {isUploadingEvidence ? "Mengunggah..." : "Upload Bukti"}
                </Button>
              </DialogFooter>
            </form>
          </FormProvider>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isFailDialogOpen}
        onOpenChange={(open) => {
          setIsFailDialogOpen(open);
          if (!open) {
            setSelectedViewing(null);
            failForm.reset();
          }
        }}
      >
        <DialogContent className="min-w-xl">
          <DialogHeader>
            <DialogTitle>Tandai Visit Gagal</DialogTitle>
            <DialogDescription>
              Berikan alasan visit ini tidak dapat dilaksanakan.
            </DialogDescription>
          </DialogHeader>
          <FormProvider {...failForm}>
            <form
              onSubmit={failForm.handleSubmit(handleSubmitFail)}
              className="grid gap-4 py-2"
            >
              <FormTextarea
                name="reason"
                label="Alasan (Opsional)"
                placeholder="Contoh: lead tidak hadir, force majeure..."
                rows={3}
              />
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsFailDialogOpen(false)}
                  disabled={isFailing}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={isFailing}
                >
                  {isFailing ? "Memproses..." : "Tandai Gagal"}
                </Button>
              </DialogFooter>
            </form>
          </FormProvider>
        </DialogContent>
      </Dialog>
    </div>
  );
}
