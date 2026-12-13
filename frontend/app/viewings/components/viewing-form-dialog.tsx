"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

import { CalendarClock, Loader2, Save } from "lucide-react";
import type { ReactNode } from "react";
import { type FieldValues, FormProvider, type UseFormReturn } from "react-hook-form";

/** Dialog form jadwal Visit dengan header dan footer bergaya sama seperti Add Lead. */
export function ViewingFormDialog<T extends FieldValues>({
  open,
  onOpenChange,
  title,
  description,
  form,
  onSubmit,
  saving,
  submitLabel,
  submitDisabled,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  form: UseFormReturn<T>;
  onSubmit: (data: T) => void | Promise<void>;
  saving: boolean;
  submitLabel: string;
  /** Isi form, biasanya ViewingScheduleFormFields; tombol simpan nonaktif bila submitDisabled. */
  submitDisabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-none flex-col gap-0 overflow-hidden rounded-2xl border border-[#D6E4FF] bg-[#FBFCFF] p-0 shadow-2xl sm:max-w-4xl">
        <DialogHeader className="shrink-0 border-b border-[#DCE7F8] bg-[linear-gradient(110deg,#F7FAFF_0%,#FFFFFF_72%)] px-6 py-5 pr-14">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF2FF] text-[#0B63F6] shadow-sm">
              <CalendarClock className="size-5" />
            </span>
            <div>
              <DialogTitle className="text-xl font-bold tracking-tight text-[#121B41]">{title}</DialogTitle>
              <DialogDescription className="mt-1 text-xs text-[#667085]">{description}</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <FormProvider {...form}>
          <form onSubmit={form.handleSubmit((data) => void onSubmit(data))} noValidate className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">{children}</div>
            <DialogFooter className="mx-0 mb-0 shrink-0 rounded-none border-t border-[#DCE7F8] bg-white px-5 py-3 sm:px-6">
              <Button type="button" variant="outline" className="border-[#C9D9F3]" disabled={saving} onClick={() => onOpenChange(false)}>
                Batal
              </Button>
              <Button type="submit" className="bg-[#0B63F6] px-5 hover:bg-[#0755D6]" disabled={saving || submitDisabled}>
                {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                {saving ? "Menyimpan..." : submitLabel}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
