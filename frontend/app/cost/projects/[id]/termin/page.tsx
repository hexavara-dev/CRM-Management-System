import { redirect } from "next/navigation";

/** Rute lama Termin Planning; termin sekarang ada di tab Termin halaman Contract. */
export default async function LegacyTerminPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/cost/projects/${id}/contract?tab=termin`);
}
