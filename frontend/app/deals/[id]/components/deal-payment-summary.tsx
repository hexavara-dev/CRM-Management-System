"use client";

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatRupiah } from "@/lib/helper";
import type { DealPayment, DealPaymentStatus, DealPaymentType } from "@/types/deal";
import { CircleDollarSign, FileText, MoreVertical, Pencil, Plus, ReceiptText, Trash2, Upload } from "lucide-react";
import { useEffect, useState } from "react";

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

function StatCard({ label, value, detail, tone = "blue" }: { label: string; value: string; detail?: string; tone?: "blue" | "green" | "orange" | "purple" }) {
  const tones = {
    blue: "bg-[#EFF8FF] text-[#175CD3]", green: "bg-[#ECFDF3] text-[#027A48]",
    orange: "bg-[#FFF6ED] text-[#C4320A]", purple: "bg-[#F4F3FF] text-[#5925DC]",
  };
  return <div className={`rounded-lg p-3 ${tones[tone]}`}><p className="text-xs font-medium opacity-80">{label}</p><p className="mt-1 text-sm font-bold text-[#101828]">{value}</p>{detail && <p className="mt-1 text-[11px] opacity-80">{detail}</p>}</div>;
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
  const [form, setForm] = useState<PaymentForm>(blankForm);
  const [editing, setEditing] = useState<DealPayment | null | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<DealPayment | null>(null);
  const [evidenceTarget, setEvidenceTarget] = useState<DealPayment | null>(null);
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);

  useEffect(() => {
    if (editing !== undefined) setForm(editing ? formFromPayment(editing) : blankForm());
  }, [editing]);

  const bookingPayment = payments.find((payment) => payment.type === "ITJ");
  const booking = payments.filter((payment) => payment.type === "ITJ").reduce((total, payment) => total + Number(payment.amount), 0);
  const paid = payments.filter((payment) => payment.status === "PAID").reduce((total, payment) => total + Number(payment.amount), 0);
  const remaining = Math.max(0, dealAmount - paid);
  const nextDue = payments.filter((payment) => payment.status === "PENDING" && payment.dueDate)
    .sort((left, right) => new Date(left.dueDate!).getTime() - new Date(right.dueDate!).getTime())[0];

  const save = async () => {
    const amount = Number(form.amount.replace(/\D/g, ""));
    if (!amount || !form.stageName.trim()) return;
    const { evidence, amount: _amount, ...data } = form;
    if (editing) await onUpdate(editing.id, { ...data, stageName: data.stageName.trim(), amount }, evidence);
    else await onCreate({ ...data, stageName: data.stageName.trim(), amount }, evidence);
    setEditing(undefined);
  };

  return (
    <section className="rounded-xl border border-[#E4E7EC] bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#EAECF0] pb-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[#101828]"><ReceiptText className="size-4 text-[#1570EF]" /> Informasi Transaksi</h2>
        <Button type="button" size="sm" className="h-8 text-xs" onClick={() => setEditing(null)}><Plus className="mr-1 size-3.5" /> Tambah Pembayaran</Button>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Nominal Booking" value={booking ? formatRupiah(booking) : "-"} detail={bookingPayment?.dueDate ? `Jatuh tempo ${formatDate(bookingPayment.dueDate)}` : undefined} />
        <StatCard label="Total Pembayaran" value={formatRupiah(paid)} tone="green" />
        <StatCard label="Sisa Pembayaran" value={formatRupiah(remaining)} tone="orange" />
        <StatCard label="Jatuh Tempo Berikutnya" value={nextDue ? formatDate(nextDue.dueDate) : "-"} detail={nextDue?.stageName} tone="purple" />
      </div>

      <div className="mt-4 overflow-x-auto rounded-lg border border-[#EAECF0]"><table className="w-full min-w-[780px] text-left text-xs"><thead className="bg-[#F9FAFB] text-[#475467]"><tr><th className="px-3 py-2.5 font-medium">Tahap Pembayaran</th><th className="px-3 py-2.5 font-medium">Nominal</th><th className="px-3 py-2.5 font-medium">Tanggal Bayar</th><th className="px-3 py-2.5 font-medium">Jatuh Tempo</th><th className="px-3 py-2.5 font-medium">Status</th><th className="px-3 py-2.5 font-medium">Evidence</th><th className="w-10 px-2 py-2.5"><span className="sr-only">Aksi</span></th></tr></thead><tbody className="divide-y divide-[#EAECF0] text-[#344054]">
        {payments.length === 0 ? <tr><td colSpan={7} className="px-3 py-8 text-center text-[#667085]">Belum ada tahapan pembayaran.</td></tr> : payments.map((payment) => <tr key={payment.id}>
          <td className="px-3 py-3 font-semibold text-[#101828]">{payment.stageName}</td><td className="px-3 py-3 font-medium">{formatRupiah(Number(payment.amount))}</td><td className="px-3 py-3">{formatDate(payment.paidAt)}</td><td className="px-3 py-3">{formatDate(payment.dueDate)}</td>
          <td className="px-3 py-3"><span className={payment.status === "PAID" ? "rounded-full bg-[#ECFDF3] px-2 py-1 text-[#027A48]" : payment.status === "CANCELLED" ? "rounded-full bg-[#FEF3F2] px-2 py-1 text-[#B42318]" : "rounded-full bg-[#FFFAEB] px-2 py-1 text-[#B54708]"}>{statusLabels[payment.status]}</span></td>
          <td className="px-3 py-3">{payment.evidenceFileUrl ? <a className="inline-flex items-center gap-1 font-medium text-[#1570EF] hover:underline" href={payment.evidenceFileUrl} target="_blank" rel="noreferrer"><FileText className="size-3.5" />{payment.evidenceFileName || "Lihat evidence"}</a> : <span className="text-[#98A2B3]">Belum ada</span>}</td>
          <td className="px-2 py-3"><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-7" aria-label={`Aksi ${payment.stageName}`}><MoreVertical className="size-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => setEditing(payment)}><Pencil /> Edit</DropdownMenuItem><DropdownMenuItem onSelect={() => { setEvidenceTarget(payment); setEvidenceFile(null); }}><Upload /> {payment.evidenceFileUrl ? "Ganti evidence" : "Upload evidence"}</DropdownMenuItem><DropdownMenuItem variant="destructive" onSelect={() => setDeleteTarget(payment)}><Trash2 /> Hapus</DropdownMenuItem></DropdownMenuContent></DropdownMenu></td>
        </tr>)}</tbody></table></div>
      <p className="mt-3 flex gap-2 text-xs leading-relaxed text-[#667085]"><CircleDollarSign className="mt-0.5 size-4 shrink-0 text-[#98A2B3]" />Informasi transaksi ini adalah pedoman pencatatan administrasi, bukan bukti pembayaran resmi dan tidak menggantikan verifikasi oleh pihak keuangan. Bukti pembayaran mengacu pada evidence di setiap tahapan.</p>

      <Dialog open={editing !== undefined} onOpenChange={(open) => !open && !saving && setEditing(undefined)}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>{editing ? "Edit Tahap Pembayaran" : "Tambah Tahap Pembayaran"}</DialogTitle><DialogDescription>Catat tahapan pembayaran dan unggah evidence bukti transfer bila tersedia.</DialogDescription></DialogHeader><div className="grid gap-4 py-2 sm:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor="paymentStageName">Nama tahap pembayaran</Label><Input id="paymentStageName" value={form.stageName} onChange={(event) => setForm((current) => ({ ...current, stageName: event.target.value }))} placeholder="Contoh: Booking" /></div>
        <div className="space-y-1.5"><Label htmlFor="paymentType">Kategori</Label><select id="paymentType" className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm" value={form.type} onChange={(event) => { const type = event.target.value as DealPaymentType; setForm((current) => ({ ...current, type, stageName: current.stageName === typeLabels[current.type] ? typeLabels[type] : current.stageName })); }}><option value="ITJ">Booking</option><option value="DP">Down Payment</option><option value="SETTLEMENT">Pelunasan</option><option value="OTHER">Lainnya</option></select></div>
        <div className="space-y-1.5"><Label htmlFor="paymentAmount">Nominal</Label><Input id="paymentAmount" inputMode="numeric" value={form.amount} onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))} placeholder="0" /></div>
        <div className="space-y-1.5"><Label htmlFor="paymentStatus">Status pembayaran</Label><select id="paymentStatus" className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm" value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as DealPaymentStatus }))}><option value="PENDING">Menunggu Pembayaran</option><option value="PAID">Lunas</option><option value="CANCELLED">Dibatalkan</option></select></div>
        <div className="space-y-1.5"><Label htmlFor="paidAt">Tanggal bayar</Label><Input id="paidAt" type="date" value={form.paidAt} onChange={(event) => setForm((current) => ({ ...current, paidAt: event.target.value }))} /></div><div className="space-y-1.5"><Label htmlFor="dueDate">Tanggal jatuh tempo</Label><Input id="dueDate" type="date" value={form.dueDate} onChange={(event) => setForm((current) => ({ ...current, dueDate: event.target.value }))} /></div>
        <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="paymentNotes">Catatan</Label><Textarea id="paymentNotes" value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} placeholder="Catatan tambahan (opsional)" /></div><div className="space-y-1.5 sm:col-span-2"><Label htmlFor="paymentEvidence">Evidence bukti transfer</Label><Input id="paymentEvidence" type="file" accept=".pdf,image/jpeg,image/png,image/webp" onChange={(event) => setForm((current) => ({ ...current, evidence: event.target.files?.[0] ?? null }))} /><p className="text-xs text-[#667085]">PDF, JPG, PNG, atau WEBP. Evidence sebelumnya tidak berubah bila tidak memilih file baru.</p></div>
      </div><DialogFooter><Button variant="outline" onClick={() => setEditing(undefined)} disabled={saving}>Batal</Button><Button onClick={() => void save()} disabled={saving || !form.stageName.trim() || !Number(form.amount.replace(/\D/g, ""))}>{saving ? "Menyimpan..." : "Simpan"}</Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={!!evidenceTarget} onOpenChange={(open) => !open && !uploadingEvidence && setEvidenceTarget(null)}><DialogContent><DialogHeader><DialogTitle>Upload Evidence Pembayaran</DialogTitle><DialogDescription>{evidenceTarget?.stageName}</DialogDescription></DialogHeader><div className="space-y-2 py-2"><Label htmlFor="replaceEvidence">Bukti transfer</Label><Input id="replaceEvidence" type="file" accept=".pdf,image/jpeg,image/png,image/webp" onChange={(event) => setEvidenceFile(event.target.files?.[0] ?? null)} /></div><DialogFooter><Button variant="outline" onClick={() => setEvidenceTarget(null)} disabled={uploadingEvidence}>Batal</Button><Button disabled={!evidenceFile || uploadingEvidence} onClick={() => evidenceTarget && evidenceFile && void onUploadEvidence(evidenceTarget.id, evidenceFile).then(() => setEvidenceTarget(null))}>{uploadingEvidence ? "Mengunggah..." : "Upload"}</Button></DialogFooter></DialogContent></Dialog>
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && !deleting && setDeleteTarget(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Hapus tahap pembayaran?</AlertDialogTitle><AlertDialogDescription>Tahap “{deleteTarget?.stageName}” beserta evidence-nya akan dihapus dan tidak dapat dipulihkan.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel><AlertDialogAction disabled={deleting} onClick={(event) => { event.preventDefault(); if (deleteTarget) void onDelete(deleteTarget.id).then(() => setDeleteTarget(null)); }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">{deleting ? "Menghapus..." : "Hapus"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    </section>
  );
}
