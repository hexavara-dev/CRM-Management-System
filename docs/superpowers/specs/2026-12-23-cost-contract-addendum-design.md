# Contract: Termin & Adendum

## Tujuan

Menu **Contract** di Project Management berisi dua tab:
- **Termin**: halaman Termin Planning yang sudah ada, dipindahkan ke sini.
- **Adendum**: riwayat perubahan kontrak (nomor, tanggal, poin perubahan, nilai kontrak baru, dokumen).

Menu "Termin Planning" di Finance dihapus.

## Keputusan

- Adendum disimpan di **tabel terpisah**, `cost_addendums`. Adendum bukan lagi kategori termin.
- Penagihan nilai tambahan tetap lewat **Termin**.
- **Nilai kontrak** yang diisi adalah total nilai kontrak setelah adendum. Persentase perubahannya dihitung dari nilai sebelumnya.
  - Nilai sebelumnya = nilai adendum sebelumnya, atau anggaran proyek kalau adendum ini yang pertama.
  - Kalau nilainya sama, persentase ditampilkan "—".
  - Nilai boleh turun.
- **Satu dokumen** per adendum (PDF/gambar), dengan pola yang sama seperti bukti Cost In.
- Adendum **tidak** mengubah tanggal proyek atau termin secara otomatis. Poin "Perpanjangan waktu" hanya dicatat sebagai teks.

## Data

`cost_addendums`
- `id`
- `project_id` → `cost_projects` (Cascade)
- `sequence`: urutan, yang dipakai untuk menampilkan No.
- `number`: Nomor Adendum, mis. "ADD-001". Diisi user dan unik per proyek.
- `date`: Tanggal adendum (Date).
- `changes`: poin perubahan (JSON array string; 1–20 poin, tiap poin maks. 255 karakter).
- `contract_value`: Decimal(18,2).
- `document_file_name`, `document_file_url`, `document_file_type`: opsional.
- `created_by_id` → `user` (SetNull), `created_at`, `updated_at`.

**Nilai kontrak proyek** = `contract_value` adendum terbaru (diurutkan berdasarkan tanggal, lalu sequence), atau anggaran kalau belum ada adendum.

Nilai ini dipakai di:
- Ringkasan Termin
- Cost In
- Cost Report
- Project Overview

Ini menggantikan rumus lama, `anggaran + total termin ADENDUM`.

Selisih termin di ringkasan Termin sekarang dihitung terhadap nilai kontrak, bukan anggaran: nilai kontrak − total termin − nominal adendum lama yang masih berupa termin. Termin `ADENDUM` baru ditolak API (`Invalid category: catat adendum di tab Adendum`).

## Data lama

Termin berkategori `ADENDUM` yang **belum punya pemasukan Cost In** dipindahkan oleh migration menjadi baris adendum:
- Nomor `ADD-00n`.
- Tanggal = `created_at`.
- Poin perubahan = keterangannya, atau "Adendum" kalau keterangannya kosong.
- Nilai kontrak = anggaran + akumulasi nominal adendum sampai urutan itu.

Setelah dipindahkan, baris termin-nya dihapus.

Kalau ada adendum lama yang sudah menerima pemasukan, barisnya dibiarkan sebagai termin, supaya tetap tertagih dan tetap terbaca di Cost In. Kategori `ADENDUM` tetap ada di enum untuk menjaga kompatibilitas, tapi form termin tidak lagi menawarkannya.

## API

- `GET /api/cost/projects/:id/addendums`: daftar adendum, nilai kontrak saat ini, dan perubahan per adendum (nominal dan %).
- `POST /api/cost/projects/:id/addendums`: multipart, file `document`.
- `PUT /api/cost/projects/:id/addendums/:addendumId`: multipart. Dokumen bisa diganti atau dihapus.
- `DELETE /api/cost/projects/:id/addendums/:addendumId`

Aturan akses:
- Melihat: `cost.planning.view`, plus harus anggota proyek, kecuali user punya `cost.projects.manage`.
- Mengubah: `cost.planning.manage`.

Semua query dibatasi tenant dan proyek, sama seperti Termin.

## Tampilan (sesuai mockup)

- Kartu ringkasan di atas tab:
  - Nilai kontrak (anggaran di bawahnya)
  - Total termin
  - Total adendum (jumlah perubahan nilai)
  - Pekerjaan belum teralokasi
- Tab Termin: isi halaman Termin Planning yang sekarang.
- Tab Adendum:
  - Kolom tabel: No., Nomor Adendum, Tanggal, Perubahan (bullet), Nilai Kontrak (+badge %), Dokumen ("Lihat Dokumen"), dan Action (menu ⋮ berisi Ubah dan Hapus).
  - Paginasi 10 baris per halaman.
  - Tombol "Add Adendum" membuka dialog: Nomor, Tanggal, Perubahan (poin bisa ditambah/dihapus), Nilai kontrak (Rupiah), dan Dokumen.
- Rute baru `/cost/projects/:id/contract?tab=termin|adendum`. Rute lama `/termin` dialihkan ke `/contract`.

## Tahapan

1. Backend: model, migration (termasuk pemindahan data lama), use case, API, nilai kontrak di modul lain, dan test.
2. Frontend: halaman Contract dengan tab Termin dan Adendum, dialog adendum, menu navigasi, dan Project Overview.
