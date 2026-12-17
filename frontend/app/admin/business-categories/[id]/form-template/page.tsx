"use client";

import { useParams } from "next/navigation";
import { TemplateSectionPage } from "../../template-section";

/** Folder ini juga berisi halaman edit, jadi daftarnya perlu halaman sendiri (bukan [section]). */
export default function TemplateSectionRoute() {
  const { id } = useParams<{ id: string }>();
  return <TemplateSectionPage categoryId={id} value="form-template" />;
}
