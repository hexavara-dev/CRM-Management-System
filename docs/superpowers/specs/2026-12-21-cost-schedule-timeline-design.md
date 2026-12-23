# Desain Cost Management — Schedule Timeline

Lanjutan dari [WBS](2026-12-10-cost-management-wbs-design.md) dan [Progress Monitoring](2026-12-10-cost-management-progress-design.md).
Sumber: task "Project Work Planning" dan mockup Schedule Timeline (Gantt Chart dan Presentase, Mingguan dan Bulanan).

## Tujuan

Jadwal pelaksanaan setiap pekerjaan WBS, berupa persentase volume per minggu, yang menjadi acuan rencana
(planned vs actual) di Progress Monitoring menggantikan kurva ideal dari rumus.

## Cakupan

Masuk:
- Halaman Schedule Timeline: tampilan Gantt Chart dan Presentase, masing-masing Mingguan dan Bulanan.
- Mengatur jadwal pekerjaan WBS paling bawah lewat mode edit, lalu menyimpannya sekaligus.
- Badge On Track / Terlambat, dan Progress Monitoring yang memakai jadwal asli.

Ditunda (belum ada di mockup):
- Milestone proyek dan WBS.
- Baseline, revisi, alasan perubahan, dan approval jadwal. Tahap ini hanya mencatat pengubah dan waktu terakhir per baris.

## Konsep

- **Satu data, empat tampilan.** Yang disimpan hanya persentase per pekerjaan per minggu. Gantt Chart, Presentase, dan
  Bulanan adalah cara lain membaca dan mengisi data yang sama.
- **Minggu** = minggu kalender per bulan: Senin–Minggu, dipotong di pergantian bulan, sehingga sebulan berisi 4–6
  minggu dan tidak ada minggu lintas bulan. Dikenali dari tanggal awalnya (Senin, atau tanggal 1 bila bulan dimulai
  di tengah minggu). Kolom diberi label Minggu 1, Minggu 2, … per bulan; tanggalnya tampil di tooltip. Minggu pertama dan terakhir
  juga dipotong tanggal proyek. Contoh Desember 2026: M1 1–6, M2 7–13, M3 14–20, M4 21–27, M5 28–31.
- **Terjadwal** = pekerjaan punya baris di minggu itu, termasuk yang persentasenya masih 0%.
- **Planned start/finish** pekerjaan = awal minggu terjadwal pertama dan akhir minggu terjadwal terakhir. Jeda di tengah boleh.
- **Target bulan** = angka yang diisi di tampilan Bulanan (`cost_schedule_months`); tidak dibagi otomatis ke minggu.
  Rincian mingguan bulan itu diisi di tampilan Mingguan, jumlahnya tidak boleh melebihi target; selama kurang, muncul
  "Mingguan kurang x%". Target 0 = bulan ditandai tanpa target. Bulan tanpa target = jumlah mingguannya.
- **Gantt** hanya menandai kapan dikerjakan (0%), tidak membagi rata; persentase diisi di tampilan Presentase.
  Tombol "Bagi rata" per baris (mode edit) membagi 100% ke bulan yang ditandai, atau target bulan ke minggu-minggunya.
- **Total** pekerjaan = bulan bertarget dihitung targetnya, bulan lain jumlah mingguannya. Boleh kurang dari 100%
  (ditandai kuning), tidak boleh lebih. Untuk kurva rencana, sisa target yang belum dirinci disebar per hari di bulannya.
- **Jadwal lengkap** = semua pekerjaan paling bawah bervolume > 0 sudah total 100%.

## Data

`cost_schedule_weeks`
- `id`, `wbs_item_id` → `cost_wbs_items` (Cascade)
- `week_start` (Date, Senin atau tanggal 1 bulan), `percent` Decimal(5,2), 0–100
- `updated_by_id` → `users` (SetNull), `created_at`, `updated_at`
- Unik `(wbs_item_id, week_start)`; index `updated_by_id`

Migrasi hanya menambah tabel. Data lama tidak berubah.

## Aturan

- Hanya pekerjaan paling bawah yang bisa dijadwalkan. Jadwal pekerjaan induk dihitung dari sub-pekerjaannya.
- Minggu harus berada di dalam tanggal proyek; total per pekerjaan maksimal 100%.
- Simpan mengirim hanya pekerjaan yang berubah. Jadwal pekerjaan itu diganti seluruhnya, semuanya dalam satu transaksi.
- Pekerjaan yang diberi sub-pekerjaan kehilangan jadwalnya, sama seperti volume dan harganya. Teks konfirmasi di WBS
  menyebutkan jadwal juga.
- Tanggal proyek tidak bisa dipersempit bila ada minggu terjadwal di luar tanggal baru (409, menyebut jumlah
  pekerjaannya). Memperpanjang selalu boleh.
- Volume pekerjaan boleh berubah; persentase jadwalnya tetap.

### Mengisi lewat Gantt Chart
- Klik kolom menjadwalkan, klik lagi membatalkan.
- Selama pembagiannya masih rata, 100% otomatis dibagi rata ke minggu terjadwal. Sisa pembulatan masuk ke minggu terakhir.
- Bila persentasenya sudah diubah manual, angka itu tidak ditimpa: minggu baru masuk 0%, dan minggu yang dibatalkan
  mengurangi total. Total yang kurang ditandai kuning.
- Bulanan: klik bulan kosong atau terisi sebagian menjadwalkan semua minggunya; klik bulan penuh membatalkan semuanya.
  Bulan terisi sebagian tampil lebih muda.

### Mengisi lewat Presentase
- Isi 0 atau dikosongkan = tidak terjadwal.
- Angka yang membuat total melebihi 100% ditolak di tempat, dengan keterangan sisa yang tersedia.
- Pekerjaan yang sudah 100%: kolom 0% dinonaktifkan (abu-abu), kolom berisi tetap bisa diubah.
- Bulanan: angka bulan dibagi ke minggunya sesuai perbandingan yang sudah ada, atau rata bila masih kosong.

## Pekerjaan induk

- Semua induk, termasuk tingkat 1: bar atau persentase gabungan sub-pekerjaannya, dibobot nilai anggaran (rata bila masih 0),
  dengan warna lebih muda dan tidak bisa diklik.

- Tingkat 1 tetap berlatar abu-abu di kolom yang kosong.

Perbedaan dengan mockup: tingkat 1 di mockup kosong, di sini berisi ringkasan supaya jadwal terbaca saat dilipat. Selain itu, di mockup 2.1 punya volume dan jadwal sendiri padahal punya sub-pekerjaan. Di sistem, volume
hanya ada di pekerjaan paling bawah, jadi kolom Volume induk kosong.

## Planned vs actual

- **Rencana pada tanggal T** = jumlah persentase minggu yang sudah lewat, ditambah minggu berjalan sebanding harinya,
  dibobot sama seperti progres aktual (nilai anggaran, rata bila masih 0).
- Dipakai hanya bila **jadwal lengkap**. Selain itu tetap kurva ideal, dengan keterangan "x dari y pekerjaan belum
  dijadwalkan penuh". Jadwal yang belum lengkap membuat rencana terlalu rendah sehingga proyek selalu terlihat tepat waktu.
- **Badge**: On Track bila aktual tertinggal paling banyak 5% dari rencana, selain itu Terlambat. Selesai bila progres 100%.
- Halaman Schedule dan Progress Monitoring memakai perhitungan yang sama, sehingga angkanya tidak bisa berbeda.

## Hak akses

| Aksi | Syarat |
| --- | --- |
| Lihat jadwal | `cost.planning.view` + bisa melihat proyeknya |
| Ubah jadwal | `cost.planning.manage` + bisa melihat proyeknya |

Tidak ada permission baru. Deskripsi keduanya ditambah kata "jadwal".

## API

| Method | Path | Permission |
| --- | --- | --- |
| GET | `/api/cost/projects/:id/schedule` | `cost.planning.view` |
| PUT | `/api/cost/projects/:id/schedule` | `cost.planning.manage` |

GET mengembalikan:
- `project`: nama, tanggal mulai, tanggal selesai
- `weeks`: `weekStart`, `start`, `end` (setelah dipotong), `month`
- `items`: pohon WBS (kode, level, induk, leaf, volume, satuan, nilai) dan `weeks` per leaf
- `summary`: progres aktual, rencana hari ini, sumber rencana (`SCHEDULE` / `IDEAL`), status, jumlah leaf bervolume dan
  yang belum lengkap

PUT menerima `{ items: [{ wbsItemId, weeks: [{ weekStart, percent }] }] }` dan mengembalikan bentuk yang sama dengan GET.

## Tampilan

`/cost/projects/[id]/schedule`, dibuka dari menu Schedule Timeline yang sekarang nonaktif.

- Kartu: Start Plan, Finish Plan, Duration Plan (dari tanggal proyek), dan Actual Progress dengan badge.
- Baris alat: Search, Gantt Chart / Presentase, Mingguan / Bulanan, dan tombol Edit Schedule.
- Mode edit: tombol menjadi **Batal** dan **Simpan Schedule**, pilihan Gantt Chart / Presentase dikunci sesuai mockup.
  Mingguan / Bulanan tetap bisa diganti karena drafnya satu. Keluar halaman dengan perubahan belum disimpan diberi peringatan.
- Tabel: kolom No., Work item, dan Volume sticky di kiri; kolom Total sticky di kanan (hanya Presentase); header tahun dan
  minggu/bulan sticky di atas; kolom waktu digeser horizontal. Saat dibuka langsung bergeser ke minggu berjalan.
- Baris induk bisa dilipat. Search mempertahankan induk dari pekerjaan yang cocok.
- Layar HP: Volume tidak sticky dan kolom Work item lebih sempit supaya kolom waktu masih terlihat.
- Keadaan: loading, WBS kosong (ajakan menyusun WBS), pencarian kosong, error, dan tanpa akses.

Performa: proyek dengan ±300 pekerjaan dan 104 minggu berarti ±31.000 kotak. Hanya kolom yang terlihat yang dirender,
dan isian Presentase baru diterapkan saat Enter atau pindah kotak, sehingga mengetik hanya merender ulang satu kotak.
