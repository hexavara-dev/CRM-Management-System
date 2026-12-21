/**
 * Permission bawaan per role. Dipakai saat company baru dibuat (createTenantDefaults) dan menjadi acuan migrasi RBAC,
 * sehingga company lama dan baru mendapat akses awal yang sama. Admin Perusahaan tetap bisa mengubahnya per company.
 */

/** Role khusus Cost Management (penggabungan CBS): hanya boleh mengakses modul Cost Management. */
export const COST_ONLY_ROLES = ['project_manager', 'mandor'] as const;
export type CostOnlyRole = (typeof COST_ONLY_ROLES)[number];

export const isCostOnlyRole = (role: unknown): role is CostOnlyRole =>
  typeof role === 'string' && (COST_ONLY_ROLES as readonly string[]).includes(role);

/** Permission modul Cost Management. ID tetap agar migrasi idempoten. */
export const COST_PERMISSIONS = [
  { id: '00000000-0000-4000-8000-000000002001', code: 'cost.projects.view', name: 'Lihat Proyek Konstruksi', feature: 'Proyek Konstruksi', description: 'Melihat proyek konstruksi dan anggotanya.' },
  { id: '00000000-0000-4000-8000-000000002002', code: 'cost.projects.manage', name: 'Kelola Proyek Konstruksi', feature: 'Proyek Konstruksi', description: 'Membuat, mengubah, dan menutup proyek konstruksi beserta anggotanya.' },
  { id: '00000000-0000-4000-8000-000000002003', code: 'cost.master.view', name: 'Lihat Master Biaya', feature: 'Master Data', description: 'Melihat kategori CBS, vendor, dan deskripsi item biaya.' },
  { id: '00000000-0000-4000-8000-000000002004', code: 'cost.master.manage', name: 'Kelola Master Biaya', feature: 'Master Data', description: 'Mengelola kategori CBS, vendor, dan deskripsi item biaya.' },
  { id: '00000000-0000-4000-8000-000000002005', code: 'cost.planning.view', name: 'Lihat Perencanaan', feature: 'WBS & Termin', description: 'Melihat WBS, RAB, jadwal, dan termin proyek.' },
  { id: '00000000-0000-4000-8000-000000002006', code: 'cost.planning.manage', name: 'Kelola Perencanaan', feature: 'WBS & Termin', description: 'Mengelola WBS, RAB, jadwal, termin, dan alokasi volume.' },
  { id: '00000000-0000-4000-8000-000000002007', code: 'cost.in.view', name: 'Lihat Cost In', feature: 'Cost In', description: 'Melihat pemasukan proyek.' },
  { id: '00000000-0000-4000-8000-000000002008', code: 'cost.in.create', name: 'Catat Cost In', feature: 'Cost In', description: 'Mencatat pemasukan proyek.' },
  { id: '00000000-0000-4000-8000-000000002009', code: 'cost.out.view', name: 'Lihat Pengeluaran', feature: 'Cost Control', description: 'Melihat pengeluaran proyek.' },
  { id: '00000000-0000-4000-8000-000000002010', code: 'cost.out.create', name: 'Catat Pengeluaran', feature: 'Cost Control', description: 'Mencatat pengeluaran proyek beserta nota.' },
  { id: '00000000-0000-4000-8000-000000002011', code: 'cost.out.approve', name: 'Setujui Pengeluaran', feature: 'Cost Control', description: 'Menyetujui atau menolak pengeluaran proyek.' },
  { id: '00000000-0000-4000-8000-000000002012', code: 'cost.progress.view', name: 'Lihat Progress', feature: 'Progress Monitoring', description: 'Melihat progres pekerjaan proyek.' },
  { id: '00000000-0000-4000-8000-000000002013', code: 'cost.progress.create', name: 'Catat Progress', feature: 'Progress Monitoring', description: 'Mencatat progres pekerjaan beserta foto.' },
  { id: '00000000-0000-4000-8000-000000002014', code: 'cost.report.view', name: 'Lihat Cost Report', feature: 'Cost Report', description: 'Melihat laporan biaya proyek.' },
  { id: '00000000-0000-4000-8000-000000002015', code: 'cost.finance.view', name: 'Lihat Finance', feature: 'Finance', description: 'Melihat rekening kas & bank dan data keuangan.' },
  { id: '00000000-0000-4000-8000-000000002016', code: 'cost.finance.manage', name: 'Kelola Finance', feature: 'Finance', description: 'Mengelola rekening kas & bank dan data keuangan.' },
] as const;
export const COST_PERMISSION_MODULE = 'Cost Management';
export const COST_PERMISSION_CODES: readonly string[] = COST_PERMISSIONS.map((permission) => permission.code);

/** Role sistem baru. ID tetap agar migrasi idempoten. */
export const COST_ROLES = [
  { id: '00000000-0000-4000-8000-000000000104', code: 'project_manager', name: 'Project Manager', description: 'Mengelola proyek konstruksi, anggaran, dan persetujuan biaya.' },
  { id: '00000000-0000-4000-8000-000000000105', code: 'mandor', name: 'Mandor', description: 'Mencatat pengeluaran dan progres pekerjaan proyek konstruksi.' },
] as const;

/** Semua permission yang ada (selain permission platform yang memang tidak ada di tabel permission). */
export const ALL_PERMISSIONS = '*';

/**
 * Peta role -> permission bawaan. `owner` dan `super_admin` mendapat semua permission, sama dengan migrasi RBAC.
 * `member` (Sales) sama dengan migrasi RBAC dan tidak mendapat permission Cost Management.
 */
export const DEFAULT_ROLE_PERMISSIONS: Record<string, typeof ALL_PERMISSIONS | readonly string[]> = {
  super_admin: ALL_PERMISSIONS,
  owner: ALL_PERMISSIONS,
  member: [
    'users.view',
    'leads.view',
    'leads.create',
    'leads.update',
    'leads.archive.view',
    'leads.archive.manage',
    'viewings.view',
    'viewings.manage',
    'deals.view',
    'deals.lost.view',
    'deals.create',
    'deals.update',
    'projects.view',
    'reservations.view',
    'reservations.create',
    'availability.view',
  ],
  project_manager: COST_PERMISSION_CODES,
  mandor: [
    'cost.projects.view',
    'cost.master.view',
    'cost.planning.view',
    'cost.out.view',
    'cost.out.create',
    'cost.progress.view',
    'cost.progress.create',
  ],
};

/**
 * Permission per menu (migrasi 20261215090000) -> permission yang selama ini membuka menu tersebut.
 * Dipakai migrasi untuk backfill dan test agar default role tenant baru konsisten dengan company lama.
 */
export const MENU_PERMISSION_SOURCES: Readonly<Record<string, string>> = {
  'pricing.view': 'projects.manage',
  'pricing.manage': 'projects.manage',
  'viewings.view': 'leads.view',
  'viewings.manage': 'leads.update',
  'leads.archive.view': 'leads.view',
  'leads.archive.manage': 'leads.update',
  'deals.lost.view': 'deals.view',
  'crm-config.labels.view': 'settings.view',
  'crm-config.labels.manage': 'settings.manage',
  'crm-config.form-templates.view': 'settings.view',
  'crm-config.form-templates.manage': 'settings.manage',
  'crm-config.lead-pipeline.view': 'settings.view',
  'crm-config.lead-pipeline.manage': 'settings.manage',
  'crm-config.deal-pipeline.view': 'settings.view',
  'crm-config.deal-pipeline.manage': 'settings.manage',
  'crm-config.lead-sources.view': 'settings.view',
  'crm-config.lead-sources.manage': 'settings.manage',
  'crm-config.lead-activities.view': 'settings.view',
  'crm-config.lead-activities.manage': 'settings.manage',
  'crm-config.archive-categories.view': 'settings.view',
  'crm-config.archive-categories.manage': 'settings.manage',
};
