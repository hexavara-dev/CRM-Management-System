# Quick Action Popup Mobile — Leads & Deals

Status: Draft (menunggu persetujuan)
Tanggal: 2026-12-14
Branch: `fix/crm-adjustments`

## Tujuan
Sales bisa mencatat aktivitas dan mengubah fase langsung dari daftar mobile (Leads & Deals), tanpa membuka halaman detail.

## Alur
Pengguna mengetuk card di `MobileRecordList`. Bottom sheet "Quick Action" terbuka, dan list di belakangnya tidak dibongkar, sehingga search, filter, chip fase, dan limit tetap terjaga. Chevron atau nama tetap bisa membuka halaman detail lewat link "Lihat detail".

## Isi popup (sesuai mockup)
1. Header: avatar inisial, nama, baris info (sama dengan card), tombol tutup.
2. Tombol kontak:
   - WhatsApp memakai `WhatsAppLink`, yang sudah ada.
   - Telepon memakai `tel:`.
   - Nomornya diambil dari `customer.phoneNumber`. Kalau nomor kosong, tombol di-disable.
3. Info ringkas:
   - Lead: Tipe Rumah (`productVariant.name`) dan Rentang Budget (`budget`, format Rp).
   - Deal: Unit (product + kode) dan Nilai Deal.
4. Dropdown fase: memakai `Select`, dengan isi fase aktif sesuai pipeline (lead atau deal).
5. Textarea "Update Aktivitas".
6. Quick action chips: jenis aktivitas aktif dari konfigurasi (`useLeadActivityTypes`).
   - Klik chip berarti memilih jenis aktivitas, dan teks contoh diisi bila textarea kosong.
   - Chip "Lainnya" menampilkan semua jenis lain.
   - Chip tidak di-hardcode karena jenis aktivitas tiap tenant berbeda.
7. Tombol "Simpan Aktivitas".

## Simpan (memakai endpoint yang sudah ada, tanpa perubahan backend)
- Aktivitas:
  - Lead: `POST /api/leadactivity`.
  - Deal: `POST /api/dealactivity`.
  - Payload-nya sama dengan halaman detail (`activityType`, `activityDate`, `notes.create`).
- Fase berubah:
  - Lead memakai `useLeadStageMove.requestMove`. Dialog evidence dan jadwal survey yang sudah ada tetap muncul bila fase tujuan mewajibkannya.
  - Deal memakai alur `requestStage` yang sama dengan halaman detail deal (block reason dan dialog evidence).
  - Logika ini tidak diduplikasi. Bagian `requestStage` deal diekstrak menjadi hook kecil `useDealStageMove`, supaya detail page dan popup memakai kode yang sama.
- Validasi:
  - Minimal harus ada aktivitas, yaitu jenis dan teks, atau perubahan fase.
  - Kalau hanya fase yang berubah, aktivitas tidak dibuat.
- Setelah sukses: toast, invalidate query list dan detail, lalu popup ditutup.

## Izin
- Tombol simpan hanya aktif bila user punya `leads.update` / `deals.update`.
- Pengecekan dari sisi backend sudah ada.

## Di luar scope
- Upload file dan pilihan tanggal aktivitas. Tanggal otomatis diisi "sekarang".
- Tampilan desktop tidak berubah.

## File
- Baru: `components/crm/mobile-quick-action-sheet.tsx`.
- `components/crm/mobile-record-list.tsx`: menambah `onSelect(item)` pada card.
- `app/leads/page.tsx` dan `app/deals/page.tsx`: wiring.
- Kemungkinan baru: `app/deals/components/use-deal-stage-move.tsx`, hasil ekstraksi dari `app/deals/[id]/page.tsx`.
