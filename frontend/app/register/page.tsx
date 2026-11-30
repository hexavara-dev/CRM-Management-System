import { redirect } from "next/navigation";

/** Pendaftaran mandiri ditutup; akun baru dibuat oleh super admin atau admin perusahaan. */
export default function RegisterPage() {
  redirect("/login");
}
