"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { LostDealRow } from "@/hooks/use-deal-lost-requests";
import { Check, Loader2, ShieldCheck, X } from "lucide-react";
import { useState } from "react";
import { customerName } from "./lost-table";

/** Verifikasi pengajuan Lost dari halaman Lost Deals (tampilan sama dengan detail Deal). */
export function LostReviewDialog({
  request, saving, onClose, onReview,
}: {
  request: LostDealRow | null;
  saving: boolean;
  onClose: () => void;
  onReview: (decision: "approve" | "reject", reviewNotes: string) => Promise<void>;
}) {
  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="flex max-h-[94vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[520px]">
        {request && <ReviewBody key={request.id} request={request} saving={saving} onClose={onClose} onReview={onReview} />}
      </DialogContent>
    </Dialog>
  );
}

function ReviewBody({ request, saving, onClose, onReview }: { request: LostDealRow; saving: boolean; onClose: () => void; onReview: (decision: "approve" | "reject", reviewNotes: string) => Promise<void> }) {
  const [notes, setNotes] = useState("");
  return (
    <>
      <DialogHeader className="shrink-0 border-b px-6 py-3">
        <DialogTitle className="flex items-center gap-2.5 text-base text-[#102A56]">
          <ShieldCheck className="size-5 text-[#1769FF]" />
          Verifikasi Lost Deal
        </DialogTitle>
        <DialogDescription>Tinjau alasan dan kronologi sebelum memberi keputusan.</DialogDescription>
      </DialogHeader>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
        <div className="grid grid-cols-2 gap-3 rounded-lg bg-[#F6F8FC] px-4 py-3 text-xs">
          <div className="min-w-0">
            <p className="text-[#667085]">Customer</p>
            <p className="truncate font-semibold text-[#102A56]">{customerName(request)}</p>
          </div>
          <div className="min-w-0">
            <p className="text-[#667085]">No. Deal</p>
            <p className="truncate font-semibold text-[#102A56]">{request.deal?.refCode || "-"}</p>
          </div>
        </div>
        <div className="rounded-lg border border-[#FEDF89] bg-[#FFFAEB] px-4 py-3">
          <p className="text-xs text-[#B54708]">Alasan Lost</p>
          <p className="text-sm font-semibold text-[#B54708]">{request.reason}</p>
          <p className="mt-2 text-xs text-[#667085]">Kronologi</p>
          <p className="whitespace-pre-wrap text-sm text-[#344054]">{request.chronology}</p>
          <p className="mt-3 border-t border-[#FEDF89] pt-2 text-xs text-[#667085]">
            Diajukan oleh <span className="font-medium text-[#344054]">{request.requestedBy.name || request.requestedBy.email}</span>
          </p>
        </div>
        <section>
          <label htmlFor="lostReviewNotes" className="mb-2 block text-xs font-semibold text-[#102A56]">
            Catatan Verifikasi <span className="font-normal text-[#667085]">(Opsional)</span>
          </label>
          <Textarea id="lostReviewNotes" rows={3} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Catatan persetujuan atau penolakan..." />
          <p className="mt-1 text-right text-xs text-[#667085]">{notes.length} / 500</p>
        </section>
      </div>
      <DialogFooter className="mx-0 mb-0 shrink-0 border-t px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:justify-between sm:px-6">
        <Button variant="outline" onClick={onClose} disabled={saving}>Tutup</Button>
        <div className="flex gap-2">
          <Button variant="outline" className="text-[#B42318] hover:text-[#B42318]" disabled={saving} onClick={() => void onReview("reject", notes)}>
            <X className="size-4" /> Tolak
          </Button>
          <Button variant="destructive" disabled={saving} onClick={() => void onReview("approve", notes)}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
            Setujui Lost
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}
