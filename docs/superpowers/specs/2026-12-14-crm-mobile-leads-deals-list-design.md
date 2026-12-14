# Desain CRM — Daftar Leads & Deals Mobile View

Status: **Disetujui 2026-12-14**.
Branch: `fix/crm-adjustments` (dari `main`).
Sumber: mockup "Daftar Leads" mobile (card mirip WhatsApp, chip fase, bottom sheet "Filter Prospek") dan task "Sajian Daftar Leads & Deals Mobile View".

## Tujuan

Di layar HP, Sales melihat Leads dan Deals sebagai **daftar card**, bisa mencari berdasarkan nama customer, memfilter berdasarkan **fase**, dan memfilter berdasarkan **label prospek**. Informasi utama terbaca tanpa membuka detail.

## Cakupan

Masuk:
- **Tampilan mobile** (layar < 768px / `md`) untuk `/leads` (tab List) dan `/deals`. Desktop tidak berubah, tabel dan filter lengkap tetap seperti sekarang.
- **Header mobile:** tombol kembali, judul "Daftar Leads" / "Daftar Deals", tombol **+** biru (Add Lead / Add Deal sesuai permission).
- **Kolom cari** "Cari nama leads..." + tombol ikon filter.
- **Chip fase** horizontal yang bisa di-scroll: "Semua" + tahapan pipeline aktif (sumber `usePipelineStages`). Satu chip aktif.
- **Card per Lead:**
  - Avatar inisial (warna lembut, konsisten per nama).
  - Nama customer.
  - Produk diminati (`project` / `location`).
  - Sumber – Campaign (mis. "Meta Ads - Ads Desember 2026"; bila tanpa campaign, sumber saja).
  - Badge label prospek dengan warna & ikon label (komponen `LabelBadge` yang sudah ada).
  - Waktu relatif di kanan atas ("2 hari").
  - Chevron; tap card → `/leads/[id]`.
- **Card per Deal:**
  - Avatar dan nama customer.
  - Produk + unit.
  - Nilai deal / metode bayar.
  - Badge fase deal.
  - Waktu relatif dari aktivitas terakhir (`lastActivityAt`).
  - Tap → `/deals/[id]`.
- **Bottom sheet "Filter Prospek":** radio "Semua Prospek" + label prospek aktif (sumber `useLeadLabels`), tombol **Terapkan**. Memakai komponen `Sheet` yang sudah ada (`side="bottom"`).
- **Pagination mobile:** tombol "Muat lebih banyak" di bawah daftar, memakai pagination server yang sudah ada.
- **State:** loading (skeleton card), kosong ("Belum ada leads" / "Tidak ada yang cocok"), dan error + coba lagi.

Tidak masuk:
- Tab Pipeline (kanban) di mobile tidak diubah.
- KPI card dan filter lanjutan desktop (Product, Sales, Sumber) disembunyikan di mobile; filter yang sudah dipilih tetap berlaku.
- Detail Lead/Deal mobile.

## Data & API

- **Leads:** sudah tersedia. Endpoint list mendukung `search`, `stageId`, dan `labelId`; respons memuat `customer`, `project`/`location`, `labels`, `source`, `campaign`, `createdAt`, `stage`. **Tidak perlu perubahan backend.**
- **Deals:** endpoint list mendukung `search` dan `stageId`, tetapi **belum mendukung `labelId`** dan respons belum memuat `labels`. Karena Deal adalah record Lead yang sama, label prospeknya ada di tabel yang sama. Perlu:
  - Backend: filter `labelId` + `labels` di respons list deal, tetap dibatasi tenant. Ditambah test.
  - Frontend: `DealFilters.labelId` dan tipe `Deal.labels`.

## Komponen

- **Baru:**
  - `components/crm/mobile-record-list.tsx`: header, cari, chip fase, daftar card, muat lebih banyak.
  - `components/crm/prospect-filter-sheet.tsx`: bottom sheet radio + Terapkan.
  - Keduanya dipakai bersama oleh Leads dan Deals.
- **Reuse:** `Input`, `Button`, `Sheet`, `Skeleton`, `LabelBadge`, `WhatsAppLink` (opsional), hook list yang sudah ada.
- Desktop dan mobile berbagi state filter yang sama di halaman, jadi tidak ada query ganda. Tampilan dipilih dengan CSS (`md:hidden` / `hidden md:block`), bukan deteksi user agent.

## Keputusan

1. Waktu relatif card Lead dari `createdAt`.
2. Deals memakai filter label prospek yang sama; backend list deal ditambah `labelId` dan `labels`.
3. Card Deal: Produk + unit, nilai deal, badge fase, waktu dari `lastActivityAt`.
4. Tombol kembali diganti tombol buka sidebar.
