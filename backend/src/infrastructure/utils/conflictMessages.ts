/**
 * Terjemahan pesan konflik (HTTP 409) berbahasa Inggris dari use case menjadi pesan spesifik untuk pengguna.
 * Pesan bisnis yang sudah berbahasa Indonesia diteruskan apa adanya oleh HttpErrorMapper.
 * Masukan sudah dibersihkan dari awalan "Conflict:" dan penanda "(conflict)".
 */
const TRANSLATIONS: Array<[RegExp, (match: RegExpMatchArray) => string]> = [
  // Data duplikat
  [/^Email already registered\.?$/i, () => 'Email sudah terdaftar. Gunakan email lain.'],
  [/^(.+) "(.+)" already exists$/i, (m) => `${label(m[1] ?? '')} "${m[2]}" sudah ada. Gunakan nama lain.`],
  [/^Campaign "(.+)" already exists in this source$/i, (m) => `Campaign "${m[1]}" sudah ada di source ini. Gunakan nama lain.`],
  [/^Form template copy already exists$/i, () => 'Salinan template form dengan nama ini sudah ada. Ganti nama salinan terlebih dahulu.'],
  [/^A value for this attribute already exists at this level$/i, () => 'Nilai spesifikasi ini sudah diisi di level yang sama.'],
  [/^A record with the same unique value already exists\.?$/i, () => 'Data dengan nilai yang sama sudah ada. Gunakan nilai lain.'],
  [/^The operation conflicts with related data\.?$/i, () => 'Data masih terhubung dengan data lain sehingga tidak dapat diproses.'],

  // Master CRM yang masih dipakai
  [/^Lead label is used by (\d+) leads and cannot be deleted; deactivate it instead$/i, (m) => `Label masih dipakai ${m[1]} Lead sehingga tidak dapat dihapus. Nonaktifkan saja.`],
  [/^Lead source is used by (\d+) leads and cannot be deleted; deactivate it instead$/i, (m) => `Source masih dipakai ${m[1]} Lead sehingga tidak dapat dihapus. Nonaktifkan saja.`],
  [/^Campaign is used by (\d+) leads and cannot be deleted; deactivate it instead$/i, (m) => `Campaign masih dipakai ${m[1]} Lead sehingga tidak dapat dihapus. Nonaktifkan saja.`],
  [/^Archive category is used by archived Leads\s*;? deactivate it instead$/i, () => 'Kategori arsip masih dipakai Lead yang diarsipkan sehingga tidak dapat dihapus. Nonaktifkan saja.'],
  [/^Pipeline stage is still used by (\d+) Leads and (\d+) Deals; move them before deleting$/i, (m) => `Tahapan masih dipakai ${m[1]} Lead dan ${m[2]} Deal. Pindahkan data tersebut sebelum menghapus tahapan.`],
  [/^Default, final, and won stages cannot be deleted$/i, () => 'Tahapan default, akhir, dan Won Deals tidak dapat dihapus.'],
  [/^Default and closing statuses cannot be deleted$/i, () => 'Status default dan status penutup tidak dapat dihapus.'],
  [/^Status is still used by (\d+) Leads, (\d+) Deals, and (\d+) Visits; reassign them before deleting$/i, (m) => `Status masih dipakai ${m[1]} Lead, ${m[2]} Deal, dan ${m[3]} kunjungan. Ganti statusnya sebelum menghapus.`],

  // Template form
  [/^Default form template must be active$/i, () => 'Template form default harus aktif.'],
  [/^Choose another default form template instead of unsetting it$/i, () => 'Template form default tidak dapat dimatikan langsung. Jadikan template lain sebagai default.'],
  [/^Default form template cannot be deactivated$/i, () => 'Template form default tidak dapat dinonaktifkan.'],
  [/^The default form template cannot be deleted$/i, () => 'Template form default tidak dapat dihapus.'],
  [/^Form template is already used by leads or deals and cannot be deleted; deactivate it instead$/i, () => 'Template form sudah dipakai Lead atau Deal sehingga tidak dapat dihapus. Nonaktifkan saja.'],
  [/^The (lead|deal) form has changed; reload the form and try again$/i, () => 'Form sudah diubah oleh admin. Muat ulang halaman lalu isi kembali.'],

  // Deal, unit, dan status
  [/^Lead already converted or archived$/i, () => 'Lead sudah dijadikan Deal atau sudah diarsipkan.'],
  [/^Lead already converted\.?$/i, () => 'Lead sudah dijadikan Deal.'],
  [/^Unit is not available$/i, () => 'Unit sudah tidak tersedia (sudah dipesan atau terjual). Pilih unit lain.'],
  [/^Deal unit status conflict$/i, () => 'Status unit Deal tidak sesuai dengan data unit. Muat ulang halaman, lalu periksa status unit di Availability.'],
  [/^Lost request conflict$/i, () => 'Deal ini sudah diproses sebagai Lost. Muat ulang halaman.'],
  [/^No default Deal stage configured$/i, () => 'Belum ada tahapan Deal default. Atur di CRM Configuration › Deals Pipeline.'],
  [/^No default Deal status configured$/i, () => 'Belum ada status Deal default. Atur status Deal terlebih dahulu.'],
  [/^No Won Deal status configured$/i, () => 'Belum ada status Deal Won. Atur status Deal terlebih dahulu.'],
  [/^No Lost Deal status configured$/i, () => 'Belum ada status Deal Lost. Atur status Deal terlebih dahulu.'],
  [/^No closing status defined for viewing in this tenant$/i, () => 'Belum ada status kunjungan berhasil. Atur status kunjungan terlebih dahulu.'],
  [/^No failed status defined for viewing in this tenant$/i, () => 'Belum ada status kunjungan gagal. Atur status kunjungan terlebih dahulu.'],

  // Harga unit
  [/^Price of a sold unit cannot be adjusted:?\s*(.*)$/i, (m) => `Harga unit yang sudah terjual tidak dapat diubah${m[1] ? `: ${m[1]}` : ''}.`],
  [/^(This unit already has|Units already have) a pending adjustment:?\s*(.*)$/i, (m) => `Unit masih punya pengajuan perubahan harga yang menunggu persetujuan${m[2] ? `: ${m[2]}` : ''}.`],
  [/^Only pending adjustments can be reviewed$/i, () => 'Pengajuan harga ini sudah diproses sebelumnya.'],

  // Produk, kategori, dan unit
  [/^a company must keep at least one active company admin$/i, () => 'Company harus memiliki minimal satu admin aktif.'],
  [/^a project root category cannot be assigned a parent$/i, () => 'Kategori utama proyek tidak dapat dipindah ke bawah kategori lain.'],
  [/^a project root category must keep the PROJECT type$/i, () => 'Kategori utama proyek harus tetap bertipe Proyek.'],
  [/^a category subtree cannot be moved into another project tree$/i, () => 'Lokasi tidak dapat dipindah ke proyek lain.'],
  [/^Category is still in use\.?\s*Deactivate it instead\.?$/i, () => 'Kategori masih dipakai sehingga tidak dapat dihapus. Nonaktifkan saja.'],
  [/^a type with units must remain$/i, () => 'Tipe unit yang masih punya unit tidak dapat dihapus.'],
  [/^a type with pricing history must remain$/i, () => 'Tipe unit yang punya riwayat harga tidak dapat dihapus.'],
  [/^a type used by leads must remain$/i, () => 'Tipe unit yang dipakai Lead tidak dapat dihapus.'],
  [/^a variant with units or pricing history must remain$/i, () => 'Tipe unit yang punya unit atau riwayat harga tidak dapat dihapus.'],
  [/^a location with pricing history must remain$/i, () => 'Lokasi yang punya riwayat harga tidak dapat dihapus.'],
  [/^a project root category cannot be changed through a regular update$/i, () => 'Kategori utama proyek tidak dapat diubah dari formulir ini.'],
  [/^the status of unit (.+) can only change through a reservation or deal\.?\s*Reload the project\.?$/i, (m) => `Status unit ${m[1]} hanya dapat berubah lewat reservasi atau Deal. Muat ulang proyek.`],
  [/^unit (.+) with reservations or deals must keep its type and location$/i, (m) => `Unit ${m[1]} sudah punya reservasi atau Deal sehingga tipe dan lokasinya tidak dapat diubah.`],
  [/^Project has units\.?\s*Deactivate it instead\.?$/i, () => 'Proyek masih punya unit sehingga tidak dapat dihapus. Nonaktifkan saja.'],
  [/^a project used by leads must remain\.?\s*Deactivate it instead\.?$/i, () => 'Proyek masih dipakai Lead sehingga tidak dapat dihapus. Nonaktifkan saja.'],
  [/^A product must keep at least one variant$/i, () => 'Proyek harus memiliki minimal satu tipe unit.'],
];

const LABELS: Array<[RegExp, string]> = [
  [/^Lead activity type$/i, 'Tipe aktivitas'],
  [/^Lead archive category$/i, 'Kategori arsip'],
  [/^Lead label$/i, 'Label'],
  [/^Lead source$/i, 'Source'],
  [/^Form template$/i, 'Template form'],
  [/^Project facility$/i, 'Fasilitas'],
];

function label(raw: string): string {
  return LABELS.find(([pattern]) => pattern.test(raw.trim()))?.[1] ?? raw.trim();
}

/** Penanda kalimat bahasa Indonesia; pesan seperti ini ditulis untuk pengguna dan aman diteruskan. */
const INDONESIAN = /\b(tidak|sudah|masih|dipakai|digunakan|hanya|harus|belum|terlebih|tahapan|proyek|rekening|kategori|nominal|pekerjaan|pemasukan|pengeluaran|saldo|unit .+ berstatus)\b/i;

/** Pesan 409 yang spesifik untuk pengguna, atau null bila pesan tidak dikenali (jatuh ke pesan umum). */
export function conflictUserMessage(message: string): string | null {
  const cleaned = message
    .replace(/^Conflict:\s*/i, '')
    .replace(/\s*\(conflict\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  for (const [pattern, render] of TRANSLATIONS) {
    const match = cleaned.match(pattern);
    if (match) return render(match);
  }
  if (INDONESIAN.test(cleaned)) {
    const sentence = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
  }
  return null;
}
