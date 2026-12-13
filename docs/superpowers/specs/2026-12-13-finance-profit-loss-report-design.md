# Desain Finance — Laporan Laba Rugi

Status: **Disetujui 2026-12-13**.
Lanjutan dari [Laporan Kas & Bank](2026-12-13-finance-cash-bank-report-design.md).
Sumber tampilan: mockup "Laporan Laba Rugi":
- Filter: Periode, Sales, Customer, Cari, tombol filter lanjutan.
- 4 kartu ringkasan.
- Tabel rincian berkelompok: Pemasukan / Pengeluaran / Laba Bersih, dengan kolom Nominal dan % dari Penjualan.
- Export Excel.

## Temuan dari repository

- **Tidak ada model "Sales Order".** Penjualan di aplikasi ini adalah **Deal** (`Lead` dengan `isDeal = true`) yang sampai di tahapan **Won** (`Stage.isWonStage`).
  - Nilai penjualan: `amount`.
  - Tanggal: `closingDate`.
  - Sales: `assignedUser`.
  - Customer: `customer`.
- **Uang masuk dari penjualan** tercatat di `DealPayment` berstatus PAID (`paidAt`, `amount`; tipe ITJ/DP/SETTLEMENT/OTHER).
- **DealPayment tidak tersambung ke transaksi Finance.** Pembayaran deal tidak otomatis menjadi transaksi INCOME kas & bank.
- **Tidak ada konsep Retur Penjualan maupun HPP** di skema. "HPP", "Pajak", dan lainnya di mockup bisa berupa **kategori pengeluaran** (master Kategori Pengeluaran).
- **Pengeluaran** tercatat sebagai transaksi Finance EXPENSE CONFIRMED per kategori, termasuk Cost Out otomatis (biasanya tanpa kategori).

## Usulan konsep (basis kas)

| Baris | Sumber | Filter Sales/Customer |
| --- | --- | --- |
| **Pemasukan** | | |
| • Penjualan (pembayaran deal) | `DealPayment` PAID, `paidAt` dalam periode | ✓ |
| • Pemasukan Lain | Transaksi Finance INCOME CONFIRMED (manual + Cost In) | – |
| **Pengeluaran** | Transaksi Finance EXPENSE CONFIRMED, satu baris per kategori + "Tanpa Kategori" | – |
| **Laba Bersih** | Pemasukan − Pengeluaran | |

- **Transfer antar rekening** tidak dihitung (bukan pendapatan/biaya).
- **Kartu ringkasan:**
  - **Total Pemasukan:** nominal + jumlah transaksi (pembayaran deal + INCOME).
  - **Total Pengeluaran:** nominal + jumlah transaksi.
  - **Laba Bersih:** nominal + Margin = Laba Bersih ÷ Total Pemasukan.
  - **Total Penjualan (Sales Order):** nilai Deal Won dengan `closingDate` dalam periode + jumlah deal. Ini nilai kontrak, bukan uang yang sudah diterima.
- **% dari Penjualan** = nominal ÷ Total Penjualan (Sales Order). Bila Total Penjualan 0 → 0,0%.
- **Format angka:** pengeluaran ditampilkan dalam kurung, dan nilai negatif berwarna merah, seperti mockup.
- **Kelompok** Pemasukan/Pengeluaran bisa dibuka/tutup (chevron).
- **Klik baris** (teks biru di mockup) membuka daftar transaksi kategori itu: Transaksi Kas & Bank dengan filter kategori dan periode, atau Deal Won untuk baris Penjualan.

## Filter

- **Periode:** sama dengan Laporan Kas & Bank (preset + rentang tanggal, maks 1 tahun).
- **Sales:** user yang punya deal. **Customer:** customer yang punya deal. Keduanya hanya memengaruhi baris Penjualan dan kartu Total Penjualan.
- **Cari:** menyaring nama baris kategori di tabel rincian (di frontend).
- **Tombol filter lanjutan (ikon slider):** Rekening (membatasi Pemasukan Lain & Pengeluaran ke satu rekening).

## Hak akses

`cost.finance.view`. Data deal tetap dibatasi tenant dari JWT. Sales/Customer dari company lain → 404.

Catatan: laporan ini memperlihatkan nominal deal semua sales kepada pemegang `cost.finance.view`.

## API

`GET /api/cost/finance/reports/profit-loss?from&to&salesId&customerId&accountId`

```json
{
  "summary": {
    "income": { "total", "count" },
    "expense": { "total", "count" },
    "net", "margin",
    "salesOrder": { "total", "count" }
  },
  "income": [{ "key": "deal-payments" | "other-income", "name", "total", "count", "percent" }],
  "expense": [{ "categoryId" | null, "code", "name", "total", "count", "percent" }],
  "options": { "sales": [{ "id", "name" }], "customers": [{ "id", "name" }] }
}
```

- Use case baru memakai agregasi (`aggregate` / `groupBy`), tanpa tabel atau migrasi baru.
- Export Excel di frontend (`exceljs`), struktur sama dengan tabel rincian.

## Tampilan

- Memakai komponen bersama `app/cost/finance/components/report-ui.tsx` (FilterBar, FilterFace, SummaryCard), ditambah varian kartu dengan baris keterangan ("0 Transaksi", "Margin 0,0%").
- Tabel rincian memakai `Table` dari `components/ui`. `DataTable` tidak dipakai karena tabel ini berkelompok, tanpa pagination.
- Menu sidebar: "Laporan Laba Rugi" di bagian Laporan Keuangan, di atas Laporan Kas & Bank.

## Keputusan

1. Basis kas: Penjualan = pembayaran deal PAID (`paidAt` dalam periode, batas hari zona Asia/Jakarta) + INCOME Finance sebagai Pemasukan Lain.
2. Retur Penjualan disembunyikan sampai datanya ada.
3. HPP/Pajak lewat kategori pengeluaran (baris dinamis per kategori).
4. Risiko dobel hitung cukup diberi catatan peringatan di halaman.
5. Filter lanjutan berisi Rekening saja.
