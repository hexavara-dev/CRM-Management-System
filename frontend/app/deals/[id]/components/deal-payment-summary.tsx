"use client";

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { RupiahInput } from "@/components/ui/rupiah-input";
import { Textarea } from "@/components/ui/textarea";
import { formatRupiah, formatRupiahCompact } from "@/lib/helper";
import type { DealPayment, DealPaymentStatus, DealPaymentType } from "@/types/deal";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { CalendarDays, CircleDollarSign, FileText, Loader2, MoreVertical, Paperclip, Pencil, Plus, ReceiptText, Trash2, Upload, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

type PaymentForm = {
  type: DealPaymentType;
  stageName: string;
  amount: string;
  status: DealPaymentStatus;
  paidAt: string;
  dueDate: string;
  notes: string;
  evidence: File | null;
};

const typeLabels: Record<DealPaymentType, string> = {
  ITJ: "Booking", DP: "Down Payment", SETTLEMENT: "Pelunasan", OTHER: "Lainnya",
};
const statusLabels: Record<DealPaymentStatus, string> = {
  PENDING: "Menunggu Pembayaran", PAID: "Lunas", CANCELLED: "Dibatalkan",
};
const toDateInput = (value?: string | null) => value?.slice(0, 10) ?? "";
const formatDate = (value?: string | null) => value
  ? new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value))
  : "-";

function blankForm(): PaymentForm {
  return { type: "ITJ", stageName: "Booking", amount: "", status: "PENDING", paidAt: "", dueDate: "", notes: "", evidence: null };
}

function formFromPayment(payment: DealPayment): PaymentForm {
  return { type: payment.type, stageName: payment.stageName, amount: String(payment.amount), status: payment.status, paidAt: toDateInput(payment.paidAt), dueDate: toDateInput(payment.dueDate), notes: payment.notes ?? "", evidence: null };
}

function RequiredMark() {
  return <span aria-hidden="true" className="ml-0.5 text-red-500">*</span>;
}

function StatCard({ label, value, detail, tone = "blue" }: { label: string; value: string; detail?: string; tone?: "blue" | "green" | "orange" | "purple" }) {
  const tones = {
    blue: "bg-primary-surface text-primary", green: "bg-success-bg text-success",
    orange: "bg-warning-bg text-[#C4320A]", purple: "bg-[#F4F3FF] text-[#5925DC]",
  };
  return <div className={`min-w-0 rounded-lg p-3 ${tones[tone]}`}><p className="text-xs font-medium opacity-80">{label}</p><p className="mt-1 break-words text-sm font-bold text-ink">{value}</p>{detail && <p className="mt-1 text-[11px] opacity-80">{detail}</p>}</div>;
}

export function DealPaymentSummary({
  payments, dealAmount, onCreate, onUpdate, onDelete, onUploadEvidence, saving, deleting, uploadingEvidence,
}: {
  payments: DealPayment[];
  dealAmount: number;
  onCreate: (data: Omit<PaymentForm, "amount" | "evidence"> & { amount: number }, evidence: File | null) => Promise<void>;
  onUpdate: (paymentId: string, data: Omit<PaymentForm, "amount" | "evidence"> & { amount: number }, evidence: File | null) => Promise<void>;
  onDelete: (paymentId: string) => Promise<void>;
  onUploadEvidence: (paymentId: string, file: File) => Promise<void>;
  saving: boolean;
  deleting: boolean;
  uploadingEvidence: boolean;
}) {
  const [editing, setEditing] = useState<DealPayment | null | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<DealPayment | null>(null);
  const [evidenceTarget, setEvidenceTarget] = useState<DealPayment | null>(null);
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);

  const bookingPayment = payments.find((payment) => payment.type === "ITJ");
  const booking = payments.filter((payment) => payment.type === "ITJ").reduce((total, payment) => total + Number(payment.amount), 0);
  const paid = payments.filter((payment) => payment.status === "PAID").reduce((total, payment) => total + Number(payment.amount), 0);
  const remaining = Math.max(0, dealAmount - paid);
  const nextDue = payments.filter((payment) => payment.status === "PENDING" && payment.dueDate)
    .sort((left, right) => new Date(left.dueDate!).getTime() - new Date(right.dueDate!).getTime())[0];

  const save = async (form: PaymentForm) => {
    const amount = Number(form.amount.replace(/\D/g, ""));
    if (!amount || !form.stageName.trim()) return;
    const { evidence, amount: _amount, ...data } = form;
    if (editing) await onUpdate(editing.id, { ...data, stageName: data.stageName.trim(), amount }, evidence);
    else await onCreate({ ...data, stageName: data.stageName.trim(), amount }, evidence);
    setEditing(undefined);
  };

  return (
    <section className="rounded-xl border border-neutral-border bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-neutral-border pb-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ink"><ReceiptText className="size-4 text-primary" /> Informasi Transaksi</h2>
        <Button type="button" size="sm" className="h-8 text-xs" onClick={() => setEditing(null)}><Plus className="mr-1 size-3.5" /> Tambah Pembayaran</Button>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Nominal Booking" value={booking ? formatRupiahCompact(booking) : "-"} detail={bookingPayment?.dueDate ? `Jatuh tempo ${formatDate(bookingPayment.dueDate)}` : undefined} />
        <StatCard label="Total Pembayaran" value={formatRupiahCompact(paid)} tone="green" />
        <StatCard label="Sisa Pembayaran" value={formatRupiahCompact(remaining)} tone="orange" />
        <StatCard label="Jatuh Tempo Berikutnya" value={nextDue ? formatDate(nextDue.dueDate) : "-"} detail={nextDue?.stageName} tone="purple" />
      </div>

      <div className="mt-4 overflow-x-auto overscroll-x-contain rounded-lg border border-neutral-border"><table className="w-full min-w-[560px] table-fixed text-left text-xs"><thead className="bg-neutral-surface text-ink-secondary"><tr><th className="w-[18%] px-3 py-2.5 font-medium">Tahap Pembayaran</th><th className="w-[15%] px-3 py-2.5 font-medium">Nominal</th><th className="w-[14%] px-3 py-2.5 font-medium">Tanggal Bayar</th><th className="w-[14%] px-3 py-2.5 font-medium">Jatuh Tempo</th><th className="w-[19%] px-3 py-2.5 font-medium">Status</th><th className="w-[14%] px-3 py-2.5 font-medium">Evidence</th><th className="w-10 px-2 py-2.5"><span className="sr-only">Aksi</span></th></tr></thead><tbody className="divide-y divide-neutral-border text-ink-secondary">
        {payments.length === 0 ? <tr><td colSpan={7} className="px-3 py-8 text-center text-ink-tertiary">Belum ada tahapan pembayaran.</td></tr> : payments.map((payment) => <tr key={payment.id}>
          <td className="break-words px-3 py-3 font-semibold text-ink">{payment.stageName}</td><td className="px-3 py-3 font-medium" title={formatRupiah(Number(payment.amount))}>{formatRupiahCompact(Number(payment.amount))}</td><td className="whitespace-nowrap px-3 py-3">{formatDate(payment.paidAt)}</td><td className="whitespace-nowrap px-3 py-3">{formatDate(payment.dueDate)}</td>
          <td className="px-3 py-3 align-top"><span className={payment.status === "PAID" ? "inline-flex max-w-full whitespace-normal break-words rounded-md bg-success-bg px-2 py-1 text-center leading-4 text-success" : payment.status === "CANCELLED" ? "inline-flex max-w-full whitespace-normal break-words rounded-md bg-danger-bg px-2 py-1 text-center leading-4 text-danger-pressed" : "inline-flex max-w-full whitespace-normal break-words rounded-md bg-warning-bg px-2 py-1 text-center leading-4 text-warning"}>{statusLabels[payment.status]}</span></td>
          <td className="min-w-0 px-3 py-3">{payment.evidenceFileUrl ? <a className="inline-flex min-w-0 max-w-full items-center gap-1 font-medium text-primary hover:underline" href={payment.evidenceFileUrl} target="_blank" rel="noreferrer" title={payment.evidenceFileName || "Lihat evidence"}><FileText className="size-3.5 shrink-0" /><span className="truncate">{payment.evidenceFileName || "Lihat evidence"}</span></a> : <span className="text-ink-subtle">Belum ada</span>}</td>
          <td className="px-2 py-3"><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-7" aria-label={`Aksi ${payment.stageName}`}><MoreVertical className="size-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => setEditing(payment)}><Pencil /> Edit</DropdownMenuItem><DropdownMenuItem onSelect={() => { setEvidenceTarget(payment); setEvidenceFile(null); }}><Upload /> {payment.evidenceFileUrl ? "Ganti evidence" : "Upload evidence"}</DropdownMenuItem><DropdownMenuItem variant="destructive" onSelect={() => setDeleteTarget(payment)}><Trash2 /> Hapus</DropdownMenuItem></DropdownMenuContent></DropdownMenu></td>
        </tr>)}</tbody></table></div>
      <p className="mt-3 flex gap-2 text-xs leading-relaxed text-ink-tertiary"><CircleDollarSign className="mt-0.5 size-4 shrink-0 text-ink-subtle" />Informasi transaksi ini adalah pedoman pencatatan administrasi, bukan bukti pembayaran resmi dan tidak menggantikan verifikasi oleh pihak keuangan. Bukti pembayaran mengacu pada evidence di setiap tahapan.</p>

      <Dialog open={editing !== undefined} onOpenChange={(open) => !open && !saving && setEditing(undefined)}>
        <DialogContent className="flex max-h-[94vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[560px]">
          {editing !== undefined && (
            <PaymentFormBody
              key={editing?.id ?? "new"}
              initial={editing ? formFromPayment(editing) : blankForm()}
              isEdit={!!editing}
              hasEvidence={!!editing?.evidenceFileUrl}
              saving={saving}
              onCancel={() => setEditing(undefined)}
              onSave={save}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!evidenceTarget} onOpenChange={(open) => !open && !uploadingEvidence && setEvidenceTarget(null)}>
        <DialogContent className="flex flex-col gap-0 overflow-hidden p-0 sm:max-w-[480px]">
          <DialogHeader className="shrink-0 border-b px-6 py-3">
            <DialogTitle className="flex items-center gap-2.5 text-base text-ink">
              <Upload className="size-5 text-primary" />
              {evidenceTarget?.evidenceFileUrl ? "Ganti Evidence Pembayaran" : "Upload Evidence Pembayaran"}
            </DialogTitle>
            <DialogDescription>Unggah bukti transfer untuk tahap pembayaran ini.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 px-6 py-4">
            {evidenceTarget && (
              <div className="grid grid-cols-2 gap-3 rounded-lg bg-neutral-surface px-4 py-3 text-xs">
                <div className="min-w-0">
                  <p className="text-ink-tertiary">Tahap Pembayaran</p>
                  <p className="truncate font-semibold text-ink">{evidenceTarget.stageName}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-ink-tertiary">Nominal</p>
                  <p className="truncate font-semibold text-ink">{formatRupiah(Number(evidenceTarget.amount))}</p>
                </div>
              </div>
            )}
            <section>
              <FieldLabel required>Bukti Transfer</FieldLabel>
              <EvidencePicker file={evidenceFile} onChange={setEvidenceFile} />
              {evidenceTarget?.evidenceFileUrl && !evidenceFile && (
                <p className="mt-1 text-xs text-ink-tertiary">Evidence saat ini ({evidenceTarget.evidenceFileName || "file"}) akan diganti dengan file baru.</p>
              )}
            </section>
          </div>
          <DialogFooter className="mx-0 mb-0 shrink-0 border-t px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:justify-between sm:px-6">
            <Button variant="outline" onClick={() => setEvidenceTarget(null)} disabled={uploadingEvidence}>Batal</Button>
            <Button disabled={!evidenceFile || uploadingEvidence} onClick={() => evidenceTarget && evidenceFile && void onUploadEvidence(evidenceTarget.id, evidenceFile).then(() => setEvidenceTarget(null))}>
              {uploadingEvidence ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
              {uploadingEvidence ? "Mengunggah..." : "Upload Evidence"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && !deleting && setDeleteTarget(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Hapus tahap pembayaran?</AlertDialogTitle><AlertDialogDescription>Tahap “{deleteTarget?.stageName}” beserta evidence-nya akan dihapus dan tidak dapat dipulihkan.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel><AlertDialogAction disabled={deleting} onClick={(event) => { event.preventDefault(); if (deleteTarget) void onDelete(deleteTarget.id).then(() => setDeleteTarget(null)); }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">{deleting ? "Menghapus..." : "Hapus"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    </section>
  );
}

const FIELD = "h-10 w-full rounded-lg border-neutral-border bg-white text-sm";
const EVIDENCE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

function FieldLabel({ htmlFor, children, required }: { htmlFor?: string; children: React.ReactNode; required?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-2 block text-xs font-semibold text-ink">
      {children}
      {required && <RequiredMark />}
    </label>
  );
}

/** Nilai "YYYY-MM-DD" <-> Date lokal, tanpa geser zona waktu. */
const parseDateInput = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  return value ? new Date(year, month - 1, day) : undefined;
};
const toDateValue = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

function DateField({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  const selected = parseDateInput(value);
  return (
    <div className="relative">
      <Popover>
        <PopoverTrigger asChild>
          <Button id={id} type="button" variant="outline" className={`${FIELD} justify-start gap-2 pr-9 font-normal ${selected ? "text-ink" : "text-ink-subtle"}`}>
            <CalendarDays className="size-4 text-ink-tertiary" />
            {selected ? formatDate(selected.toISOString()) : "Pilih tanggal"}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar mode="single" selected={selected} defaultMonth={selected} onSelect={(date) => date && onChange(toDateValue(date))} />
        </PopoverContent>
      </Popover>
      {selected && (
        <button type="button" aria-label="Hapus tanggal" onClick={() => onChange("")} className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-ink-subtle hover:text-ink-secondary">
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

function PaymentFormBody({
  initial, isEdit, hasEvidence, saving, onCancel, onSave,
}: {
  initial: PaymentForm;
  isEdit: boolean;
  hasEvidence: boolean;
  saving: boolean;
  onCancel: () => void;
  onSave: (form: PaymentForm) => Promise<void>;
}) {
  const [form, setForm] = useState<PaymentForm>(initial);
  const update = <K extends keyof PaymentForm>(key: K, value: PaymentForm[K]) => setForm((current) => ({ ...current, [key]: value }));
  const valid = !!form.stageName.trim() && !!Number(form.amount.replace(/\D/g, ""));

  return (
    <>
      <DialogHeader className="shrink-0 border-b px-6 py-3">
        <DialogTitle className="flex items-center gap-2.5 text-base text-ink">
          <ReceiptText className="size-5 text-primary" />
          {isEdit ? "Edit Tahap Pembayaran" : "Tambah Tahap Pembayaran"}
        </DialogTitle>
        <DialogDescription>Catat tahapan pembayaran dan unggah evidence bukti transfer bila tersedia.</DialogDescription>
      </DialogHeader>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <section>
            <FieldLabel htmlFor="paymentStageName" required>Nama Tahap Pembayaran</FieldLabel>
            <Input id="paymentStageName" required className={FIELD} value={form.stageName} onChange={(event) => update("stageName", event.target.value)} placeholder={form.type === "OTHER" ? "Contoh: Cicilan ke-3, Biaya Notaris" : "Contoh: DP 1, DP 2"} />
          </section>
          <section>
            <FieldLabel required>Kategori</FieldLabel>
            <SearchableSelect
              value={form.type}
              clearable={false}
              placeholder="Pilih kategori"
              searchPlaceholder="Cari kategori..."
              options={(Object.keys(typeLabels) as DealPaymentType[]).map((type) => ({ value: type, label: typeLabels[type] }))}
              onChange={(next) => {
                if (!next) return;
                const type = next as DealPaymentType;
                // Nama tahap mengikuti kategori selama masih bawaan/kosong; nama ketikan user tidak disentuh.
                // "Lainnya" tidak punya nama bermakna, jadi dikosongkan agar diisi sendiri.
                setForm((current) => {
                  const isDefaultName = !current.stageName.trim() || Object.values(typeLabels).includes(current.stageName.trim());
                  if (!isDefaultName) return { ...current, type };
                  return { ...current, type, stageName: type === "OTHER" ? "" : typeLabels[type] };
                });
              }}
              triggerClassName={FIELD}
            />
          </section>
          <section>
            <FieldLabel htmlFor="paymentAmount" required>Nominal</FieldLabel>
            <RupiahInput id="paymentAmount" required className="h-10 rounded-lg border-neutral-border bg-white shadow-none" value={form.amount} onValueChange={(value) => update("amount", value)} placeholder="0" />
          </section>
          <section>
            <FieldLabel required>Status Pembayaran</FieldLabel>
            <SearchableSelect
              value={form.status}
              clearable={false}
              placeholder="Pilih status"
              searchPlaceholder="Cari status..."
              options={(Object.keys(statusLabels) as DealPaymentStatus[]).map((status) => ({ value: status, label: statusLabels[status] }))}
              onChange={(next) => next && update("status", next as DealPaymentStatus)}
              triggerClassName={FIELD}
            />
          </section>
          <section>
            <FieldLabel htmlFor="paidAt">Tanggal Bayar</FieldLabel>
            <DateField id="paidAt" value={form.paidAt} onChange={(value) => update("paidAt", value)} />
          </section>
          <section>
            <FieldLabel htmlFor="dueDate">Tanggal Jatuh Tempo</FieldLabel>
            <DateField id="dueDate" value={form.dueDate} onChange={(value) => update("dueDate", value)} />
          </section>
          <section className="sm:col-span-2">
            <FieldLabel htmlFor="paymentNotes">Catatan</FieldLabel>
            <Textarea id="paymentNotes" rows={3} maxLength={500} className="rounded-lg border-neutral-border" value={form.notes} onChange={(event) => update("notes", event.target.value)} placeholder="Catatan tambahan (opsional)" />
            <p className="mt-1 text-right text-xs text-ink-tertiary">{form.notes.length} / 500</p>
          </section>
          <section className="sm:col-span-2">
            <FieldLabel>Evidence Bukti Transfer</FieldLabel>
            <EvidencePicker file={form.evidence} onChange={(file) => update("evidence", file)} />
            {isEdit && hasEvidence && !form.evidence && (
              <p className="mt-1 text-xs text-ink-tertiary">Evidence sebelumnya tetap dipakai bila tidak memilih file baru.</p>
            )}
          </section>
        </div>
      </div>

      <DialogFooter className="mx-0 mb-0 mt-auto shrink-0 border-t px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:justify-between sm:px-6">
        <Button variant="outline" onClick={onCancel} disabled={saving}>Batal</Button>
        <Button onClick={() => void onSave(form)} disabled={saving || !valid}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
          {saving ? "Menyimpan..." : isEdit ? "Simpan Perubahan" : "Simpan Pembayaran"}
        </Button>
      </DialogFooter>
    </>
  );
}

/** Area pilih evidence (klik/tarik file) yang dipakai form pembayaran dan dialog Upload Evidence. */
function EvidencePicker({ file, onChange }: { file: File | null; onChange: (file: File | null) => void }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const pick = (files: FileList | null) => {
    const next = files?.[0];
    if (!next) return;
    if (!EVIDENCE_TYPES.includes(next.type)) {
      toast.error(`${next.name}: format file tidak didukung.`);
      return;
    }
    onChange(next);
  };
  return (
    <>
      <input
        ref={fileInput}
        type="file"
        accept=".pdf,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(event) => {
          pick(event.target.files);
          event.target.value = "";
        }}
      />
      {file ? (
        <div className="flex items-center gap-3 rounded-md border border-neutral-border px-3 py-2">
          <span className={`flex size-8 shrink-0 items-center justify-center rounded ${file.type === "application/pdf" ? "bg-danger-bg text-danger" : "bg-primary-surface text-primary"}`}>
            {file.type === "application/pdf" ? <FileText className="size-4" /> : <Paperclip className="size-4" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-ink">{file.name}</p>
            <p className="text-xs text-ink-tertiary">{file.size >= 1024 * 1024 ? `${(file.size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB`}</p>
          </div>
          <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`Hapus ${file.name}`} onClick={() => onChange(null)}>
            <Trash2 className="size-4 text-danger" />
          </Button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            pick(event.dataTransfer.files);
          }}
          className="flex w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-primary/50 bg-primary-surface px-4 py-5 text-center transition-colors hover:bg-primary-surface"
        >
          <Upload className="size-6 text-primary" />
          <span className="text-xs font-semibold text-ink">Klik untuk upload atau tarik file ke sini</span>
          <span className="text-xs text-ink-tertiary">PDF, JPG, PNG, atau WEBP</span>
        </button>
      )}
    </>
  );
}
