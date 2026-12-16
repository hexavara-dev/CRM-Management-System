import { redirect } from "next/navigation";
import { TEMPLATE_SECTIONS, templateBase } from "@/lib/template-sections";

/** Atur Template langsung membuka bagian pertama; bagian lain dipilih dari sidebar. */
export default async function TemplateIndexPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`${templateBase(id)}/${TEMPLATE_SECTIONS[0]!.value}`);
}
