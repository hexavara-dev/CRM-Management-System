# Desain Finance — Laporan Kas & Bank

Status: **Disetujui 2026-12-13**.
Lanjutan dari [Buku Besar](2026-12-13-finance-ledger-design.md).
Sumber tampilan: mockup "Laporan Kas & Bank" (3 kartu ringkasan, filter, Saldo Per Rekening, Pengeluaran Per Kategori, Detail Transaksi, export Excel & PDF).

## Konsep

- Laporan arus kas seluruh rekening kas & bank dalam satu periode.
- Sama seperti Buku Besar, **hanya transaksi CONFIRMED** yang dihitung pada angka ringkasan, saldo per rekening, dan pengeluaran per kategori.
- **Masuk** = INCOME + transfer masuk. **Keluar** = EXPENSE + transfer keluar.
- **Transfer antar rekening internal:**
  - Rekening = Semua: transfer tidak dihitung di kartu Total Masuk/Keluar, karena uangnya hanya pindah rekening (netral). Di tabel Saldo Per Rekening, transfer tetap dihitung per rekening.
  - Satu rekening dipilih: transfer masuk/keluar rekening itu ikut dihitung.
- **Saldo Bersih** = Total Masuk − Total Keluar pada periode.
- **Saldo Awal per rekening** = saldo pembukaan + mutasi CONFIRMED sebelum Tgl Mulai (rumus Buku Besar). **Saldo Akhir** = Saldo Awal + Masuk − Keluar.

## Cakupan

Masuk:
- Halaman `/cost/finance/reports/cash-bank`, menu sidebar "Laporan Kas & Bank" di bagian **Laporan Keuangan**. Menu laporan lain menyusul per tahap.
- Kartu ringkasan: Total Masuk (hijau), Total Keluar (merah), Saldo Bersih (biru).
- Filter satu baris, gaya kotak seperti Buku Besar:
  - Periode preset: 7 hari, 30 hari, Bulan ini, Tahun ini, Custom.
  - Tgl Mulai dan Tgl Akhir. Mengubah tanggal manual → preset jadi Custom.
  - Rekening, Kategori, Jenis Transaksi, Status (default Semua).
- **Saldo Per Rekening:** Kode, Nama, Saldo Awal, Total Masuk, Total Keluar, Saldo Akhir, ditambah baris Total. Rekening nonaktif tetap tampil bila punya saldo/mutasi.
- **Pengeluaran Per Kategori:** Kode, Kategori, Jumlah Transaksi, Total. Pengeluaran tanpa kategori (mis. dari Cost Out) masuk baris "Tanpa Kategori".
- **Detail Transaksi:** Tanggal, No. Transaksi, Rekening, Jenis, Kategori, Referensi, Jumlah, Status, dengan pagination. Klik No. Transaksi membuka detail transaksi.
- Export **Excel** dan **PDF** berisi ringkasan, kedua tabel rekap, dan detail transaksi sesuai filter.

Tidak masuk:
- Laporan Laba Rugi, Laba Sales, Piutang, dan Hutang (tahap berikutnya).
- Grafik.
- Tabel atau migrasi baru (hanya baca).

## Filter mana memengaruhi apa

| Filter | Kartu ringkasan | Saldo Per Rekening | Per Kategori | Detail Transaksi |
| --- | --- | --- | --- | --- |
| Periode | ✓ | ✓ | ✓ | ✓ |
| Rekening | ✓ | ✓ (hanya rekening itu) | ✓ | ✓ |
| Kategori | ✓ (Keluar hanya kategori itu) | – | ✓ | ✓ |
| Jenis | ✓ | – | – (selalu Pengeluaran) | ✓ |
| Status | – (selalu CONFIRMED) | – | – | ✓ |

Saldo Per Rekening tidak ikut filter Kategori dan Jenis, supaya saldo akhirnya tetap sama dengan Buku Besar.

## Hak akses

`cost.finance.view`. Semua query dibatasi `tenantId` dari JWT. Rekening atau kategori milik company lain → 404.

## API

| Method | Path | Isi |
| --- | --- | --- |
| GET | `/api/cost/finance/reports/cash-bank` | ringkasan, saldo per rekening, pengeluaran per kategori |
| GET | `/api/cost/finance/transactions` (sudah ada) | detail transaksi; ditambah filter `categoryId` |

Query laporan: `from`, `to` (wajib, maks 1 tahun), `accountId`, `categoryId`, `type`.

Respons:

```json
{
  "summary": { "totalIn", "totalOut", "net" },
  "accounts": [{ "id", "code", "name", "isActive", "openingBalance", "totalIn", "totalOut", "closingBalance" }],
  "accountTotals": { "openingBalance", "totalIn", "totalOut", "closingBalance" },
  "categories": [{ "id" | null, "code" | null, "name", "count", "total" }]
}
```

- Use case baru `FinanceCashBankReportUseCase` memakai agregasi `groupBy`, bukan memuat semua baris.
- Export detail memakai endpoint transaksi per halaman 100 (maks 50 halaman = 5.000 baris).

## Tampilan

- Komponen kotak filter dan kartu ringkasan dari halaman Buku Besar dipindah ke `app/cost/finance/components/` agar dipakai bersama, bukan disalin.
- Tabel memakai `DataTable`:
  - Detail Transaksi dengan pagination server (`TablePagination`).
  - Kedua tabel rekap tanpa pagination.
- Export:
  - Excel: `exceljs`, satu sheet per bagian.
  - PDF: `jspdf` + `jspdf-autotable`, keduanya sudah terpasang.
- Halaman memakai scroll biasa (tiga tabel bertumpuk), jadi pagination berada di bawah tabel Detail Transaksi, tidak sticky di layar.

## Pengujian

- Unit test use case:
  - Transfer netral saat Rekening = Semua, ikut dihitung saat satu rekening dipilih.
  - Saldo awal sebelum periode.
  - Baris "Tanpa Kategori".
  - Filter kategori dan jenis.
  - PENDING/REJECTED tidak dihitung.
  - Tenant scope.
- Validator query dan filter `categoryId` baru di endpoint transaksi.

## Keputusan

1. Transfer netral saat Rekening = Semua; dihitung saat satu rekening dipilih.
2. Filter Status hanya memengaruhi Detail Transaksi; rekap selalu CONFIRMED.
3. Halaman scroll biasa; pagination hanya di Detail Transaksi.
4. Kode di Pengeluaran Per Kategori = kode kategori pengeluaran.
