"use client";

import { useParams } from "next/navigation";
import { TemplateSectionPage } from "../../template-section";

export default function TemplateSectionRoute() {
  const { id, section } = useParams<{ id: string; section: string }>();
  return <TemplateSectionPage categoryId={id} value={section} />;
}
