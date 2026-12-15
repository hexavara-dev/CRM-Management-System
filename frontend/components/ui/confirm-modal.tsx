"use client";

import type { ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: ReactNode;
  loading?: boolean;
  cancelLabel?: string;
  confirmLabel?: string;
  confirmDisabled?: boolean;
  children?: ReactNode;
  /** "split": judul bergaris bawah dan dua tombol lebar sejajar (desain CBS). */
  variant?: "default" | "split";
  /** "default" untuk tindakan yang tidak merusak (mis. pulihkan); bawaan "destructive". */
  tone?: "destructive" | "default";
  /** Teks tombol saat loading; bawaan "Deleting...". */
  loadingLabel?: string;
}

export function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  loading,
  cancelLabel = "Cancel",
  confirmLabel = "Confirm",
  confirmDisabled = false,
  children,
  variant = "default",
  tone = "destructive",
  loadingLabel = "Deleting...",
}: ConfirmModalProps) {
  const split = variant === "split";
  return (
    <AlertDialog open={isOpen} onOpenChange={onClose}>
      <AlertDialogContent className={cn(split && "gap-0 p-0 sm:max-w-xl")}>
        <AlertDialogHeader className={cn(split && "gap-0")}>
          <AlertDialogTitle className={cn(split && "w-full border-b border-neutral-border px-5 py-4 text-lg font-semibold text-ink")}>{title}</AlertDialogTitle>
          <AlertDialogDescription className={cn(split && "px-5 pt-5 text-base text-ink")}>{description}</AlertDialogDescription>
          {children}
        </AlertDialogHeader>
        <AlertDialogFooter
          className={cn(split && "mx-5 mt-5 mb-0 grid grid-cols-2 gap-3 rounded-none border-t border-neutral-border bg-transparent px-0 pt-5 pb-5 sm:grid")}
        >
          <AlertDialogCancel disabled={loading} className={cn(split && "h-11 border-primary text-primary hover:bg-primary-surface hover:text-primary")}>
            {cancelLabel}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={loading || confirmDisabled}
            onClick={(e) => {
              e.preventDefault();
              onConfirm();
            }}
            className={cn(
              split
                ? "h-11 bg-primary text-white hover:bg-primary-hover"
                : tone === "destructive"
                  ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  : "bg-[#0B63F6] text-white hover:bg-[#0755D6]",
            )}
          >
            {loading ? loadingLabel : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
