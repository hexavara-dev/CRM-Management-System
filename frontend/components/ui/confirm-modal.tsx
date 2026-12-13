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
  tone = "destructive",
  loadingLabel = "Deleting...",
}: ConfirmModalProps) {
  return (
    <AlertDialog open={isOpen} onOpenChange={onClose}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
          {children}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            disabled={loading || confirmDisabled}
            onClick={(e) => {
              e.preventDefault();
              onConfirm();
            }}
            className={tone === "destructive" ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : "bg-[#0B63F6] text-white hover:bg-[#0755D6]"}
          >
            {loading ? loadingLabel : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
