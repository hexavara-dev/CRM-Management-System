import {
  Archive,
  CalendarDays,
  Columns3,
  Database,
  FileText,
  GitBranch,
  type LucideIcon,
  Ruler,
  Sparkles,
  Tag,
  Tags,
  Target,
} from "lucide-react";

/**
 * Bagian halaman Atur Template kategori bisnis. `value` = segmen URL `/admin/business-categories/:id/:value`;
 * untuk CRM sama dengan segmen /crm-configuration/... agar link di dalam halaman tetap kembali ke bagian ini.
 */
export type TemplateSection = {
  value: string;
  label: string;
  /** Judul halaman konfigurasi yang ditanam. */
  title: string;
  icon: LucideIcon;
  /** Bagian halaman yang disembunyikan karena berisi data, bukan konfigurasi. */
  hidden?: string[];
};

export const TEMPLATE_GROUPS: { label: string; items: TemplateSection[] }[] = [
  {
    label: "CRM",
    items: [
      { value: "leads-pipeline", label: "Fase Leads", title: "Konfigurasi Leads Pipeline", icon: Columns3 },
      { value: "deals-pipeline", label: "Fase Deals", title: "Konfigurasi Deals Pipeline", icon: GitBranch },
      { value: "leads-label", label: "Label", title: "Konfigurasi Leads Label", icon: Tag },
      { value: "leads-source", label: "Sumber & Campaign", title: "Konfigurasi Leads Source", icon: Target },
      { value: "leads-activity", label: "Jenis Aktivitas", title: "Konfigurasi Leads Activity", icon: CalendarDays },
      { value: "leads-archive-category", label: "Kategori Arsip", title: "Konfigurasi Kategori Arsip", icon: Archive },
      { value: "form-template", label: "Form Template", title: "Konfigurasi Form Template", icon: FileText },
    ],
  },
  {
    label: "Produk",
    items: [
      { value: "specifications", label: "Spesifikasi Unit", title: "Specifications & Media", icon: Ruler },
      { value: "facilities", label: "Fasilitas", title: "Konfigurasi Fasilitas", icon: Sparkles },
    ],
  },
  {
    label: "Cost & Finance",
    items: [
      // Vendor adalah data company, bukan konfigurasi, dan tidak ikut disalin.
      { value: "cost-master", label: "Master Biaya", title: "Master Data", icon: Database, hidden: ["vendors"] },
      { value: "expense-categories", label: "Kategori Pengeluaran", title: "Kategori Pengeluaran", icon: Tags },
    ],
  },
];

export const TEMPLATE_SECTIONS = TEMPLATE_GROUPS.flatMap((group) => group.items);

export const templateBase = (categoryId: string) => `/admin/business-categories/${categoryId}`;

/** `/admin/business-categories/:id/...` → id kategori; selain itu null. */
export function templateCategoryIdFromPath(pathname: string) {
  return pathname.match(/^\/admin\/business-categories\/([0-9a-f-]{36})(?:\/|$)/i)?.[1] ?? null;
}
