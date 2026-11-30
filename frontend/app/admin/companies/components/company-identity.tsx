import { Building2 } from "lucide-react";
import { cn } from "@/lib/utils";

/** Logo company, atau ikon gedung bila belum ada logo. */
export function CompanyLogo({ name, logoUrl, size = "sm" }: { name: string; logoUrl: string | null; size?: "sm" | "lg" }) {
  const box = size === "lg" ? "size-12 sm:size-14 rounded-xl" : "size-8 rounded-lg";
  if (logoUrl) {
    return (
      <img src={logoUrl} alt={`Logo ${name}`} className={cn(box, "shrink-0 border border-[#E4E4E7] bg-white object-contain")} />
    );
  }
  return (
    <span className={cn(box, "flex shrink-0 items-center justify-center bg-[#E5F1FA] text-[#1980C0]")}>
      <Building2 className={size === "lg" ? "size-6 sm:size-7" : "size-4"} />
    </span>
  );
}

export function CompanyStatus({ isActive }: { isActive: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", isActive ? "text-[#12833B]" : "text-[#667085]")}>
      <span aria-hidden="true" className={cn("size-2 rounded-full", isActive ? "bg-[#1E9E55]" : "bg-[#98A2B3]")} />
      {isActive ? "Active" : "Inactive"}
    </span>
  );
}
