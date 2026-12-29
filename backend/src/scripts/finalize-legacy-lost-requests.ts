import { prisma } from '../infrastructure/database/prisma.js';
import { DealDetailUseCase } from '../usecases/deal/DealDetailUseCase.js';

/**
 * Sekali jalan: pengajuan Lost lama yang masih "Menunggu" dijadikan Lost seperti Lost langsung.
 * Tanpa --apply hanya menampilkan daftar yang akan diproses. Aman dijalankan berulang.
 *   node dist/scripts/finalize-legacy-lost-requests.js           (cek)
 *   node dist/scripts/finalize-legacy-lost-requests.js --apply   (proses)
 */
async function main() {
  const apply = process.argv.includes('--apply');
  const results = await new DealDetailUseCase(prisma).finalizeLegacyLostRequests({ apply });
  if (!results.length) {
    console.log('Tidak ada pengajuan Lost lama yang menunggu.');
    return;
  }
  for (const row of results) {
    console.log(`${row.outcome.padEnd(12)} ${row.deal ?? row.requestId}${row.error ? ` - ${row.error}` : ''}`);
  }
  const failed = results.filter((row) => row.outcome === 'failed').length;
  console.log(
    apply
      ? `Selesai: ${results.length - failed} diproses, ${failed} gagal.`
      : `${results.length} pengajuan akan dijadikan Lost. Jalankan ulang dengan --apply untuk memproses.`,
  );
  if (failed) process.exitCode = 1;
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
