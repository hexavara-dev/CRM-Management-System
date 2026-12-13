# Desain Finance — Buku Besar (Ledger per Rekening)

Status: **Disetujui 2026-12-13**.
Lanjutan dari modul Finance: Rekening Kas & Bank, Kategori Pengeluaran, Transaksi Kas & Bank.
Sumber tampilan: mockup "Buku Besar" (filter, 4 kartu ringkasan, tabel mutasi, pagination, export Excel).

## Konsep

- Buku besar = daftar mutasi **satu rekening** dalam satu periode, dengan saldo berjalan.
- **Debit (masuk)**: INCOME di rekening ini, atau TRANSFER dengan rekening ini sebagai tujuan.
- **Kredit (keluar)**: EXPENSE di rekening ini, atau TRANSFER dengan rekening ini sebagai asal.
- Hanya transaksi **CONFIRMED** yang mengubah saldo. Rumus saldo sama dengan `financeBalances.ts`.
- **Saldo Awal periode** = `openingBalance` rekening + mutasi CONFIRMED sebelum `dateFrom`.
- **Total Debit / Total Kredit** = jumlah mutasi CONFIRMED dalam periode. Filter jenis, status, dan cari tidak ikut mempengaruhi angka ini, supaya saldo tetap benar.
- **Saldo Akhir** = Saldo Awal + Total Debit − Total Kredit.
- **Saldo berjalan per baris** hanya diisi untuk baris CONFIRMED. Baris PENDING/REJECTED tampil dengan saldo "-".
- Urutan baris: `transactionDate` naik, lalu `createdAt`, lalu `number`, supaya saldo berjalan deterministik.

## Cakupan

Masuk:
- Halaman `/cost/finance/ledger` dan menu sidebar "Buku Besar" di bawah Transaksi Kas & Bank.
- Filter:
  - Periode (default bulan berjalan)
  - Akun/rekening (wajib; default rekening aktif pertama)
  - Jenis (Penerimaan/Pengeluaran/Transfer)
  - Status
  - Cari nomor transaksi/keterangan
  - Tombol Reset
- Judul rekening, contoh "Kas Kecil 1 (2839311)", memakai `name` + `accountNumber`, atau `code` bila nomor kosong.
- Kartu Saldo Awal, Total Debit, Total Kredit, Saldo Akhir (Saldo Akhir di-highlight).
- Tabel berpagination.
- Export Excel untuk semua baris sesuai filter (bukan hanya halaman aktif).

Tidak masuk:
- Jurnal double-entry/COA. Belum ada di skema, jadi "akun" = rekening kas & bank.
- Buku besar lintas semua rekening sekaligus.
- Export PDF.
- Tabel/migrasi baru, karena tahap ini hanya membaca data.

## Hak akses

| Aksi | Syarat |
| --- | --- |
| Lihat buku besar dan export | `cost.finance.view` |

Rekening dan transaksi selalu difilter `tenantId` dari JWT. Rekening milik company lain → 404.

## API

| Method | Path | Permission |
| --- | --- | --- |
| GET | `/api/cost/finance/ledger` | `cost.finance.view` |

Query (divalidasi di backend):
- `accountId` (wajib, uuid)
- `dateFrom` dan `dateTo` (YYYY-MM-DD, wajib, `dateFrom` ≤ `dateTo`)
- `type`, `status`, `search` (opsional)
- `page` dan `limit` (default 1/20, maks 100). `all=true` mengembalikan semua baris terfilter untuk export.

Baris periode satu rekening dimuat sekali, saldo berjalan dihitung di memori, lalu difilter dan dipaginasi. Volume per rekening per periode kecil, dan cara ini menjamin saldo berjalan konsisten antar halaman.

Respons:

```json
{
  "account": { "id", "code", "name", "accountNumber", "type" },
  "summary": { "openingBalance", "totalDebit", "totalCredit", "closingBalance" },
  "data": [{
    "id", "number", "transactionDate", "description", "type", "status",
    "debit", "credit", "balance",
    "reference": { "source", "id" } | null,
    "project": { "id", "name" } | null,
    "category": { "id", "name" } | null,
    "counterAccount": { "id", "name" } | null
  }],
  "meta": { "page", "limit", "total" }
}
```

Nilai uang dikirim sebagai string desimal, sama seperti endpoint finance lain.

Implementasi:
- `FinanceLedgerUseCase` di `usecases/finance/`, ditambah controller tipis dan validator.

## Tampilan

- Pola mengikuti halaman Transaksi Kas & Bank: komponen `frontend/components/ui`, hook TanStack Query baru `useFinanceLedger` (query key memuat semua filter), dan design token.
- Kolom tabel (usulan, menggantikan kolom mockup yang janggal):
  Tanggal · No. Transaksi · Keterangan · Referensi (link Cost In/Out via `ReferenceLink`) · Proyek · Debit · Kredit · Saldo · Status
- Klik No. Transaksi membuka detail transaksi yang sudah ada.
- State loading, kosong ("Belum ada transaksi pada periode ini"), dan error ditampilkan.
- Export Excel dibuat di frontend dengan `exceljs` (sudah dipakai di `app/types/page.tsx`). Isinya baris ringkasan + tabel.

## Pengujian

- Unit test use case:
  - Saldo awal dengan transaksi sebelum periode.
  - TRANSFER masuk dan keluar.
  - PENDING/REJECTED tidak mengubah saldo.
  - Saldo berjalan lintas halaman.
  - Rekening company lain → 404.
- Pengecekan: backend lint/build/test, frontend `tsc` + Biome.

## Keputusan

1. Kolom: Tanggal · No. Transaksi · Keterangan · Referensi · Proyek · Debit · Kredit · Saldo · Status ("Dept" = Proyek).
2. Filter jenis: Penerimaan/Pengeluaran/Transfer.
3. PENDING/REJECTED tetap tampil (default status = semua) dengan saldo "-".
4. Rekening nonaktif boleh dipilih, diberi label "(nonaktif)".
