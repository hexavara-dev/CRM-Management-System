"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { TemplateEditor } from "@/app/crm-configuration/form-template/template-editor";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { entityParam, useFormTemplate } from "@/hooks/use-form-templates";
import { errorMessage } from "@/hooks/use-projects";
import { TemplateConfig, TemplateFrame } from "../../../template-frame";

/** Tambah (`new`) atau edit form template pada template kategori bisnis. */
export default function TemplateFormTemplatePage() {
  const { id, templateId } = useParams<{ id: string; templateId: string }>();
  const backHref = `/admin/business-categories/${id}/form-template`;
  return (
    <TemplateFrame categoryId={id} section="Form Template">
      {() => (
        <TemplateConfig categoryId={id} title="Konfigurasi Form Template">
          {templateId === "new" ? (
            <Suspense>
              <NewTemplate />
            </Suspense>
          ) : (
            <ExistingTemplate templateId={templateId} backHref={backHref} />
          )}
        </TemplateConfig>
      )}
    </TemplateFrame>
  );
}

/** `?entity=deal` membuat template form Deal. */
function NewTemplate() {
  const entity = entityParam(useSearchParams().get("entity"));
  return <TemplateEditor key={entity} entity={entity} canWrite />;
}

function ExistingTemplate({ templateId, backHref }: { templateId: string; backHref: string }) {
  const template = useFormTemplate(templateId);
  if (template.data) {
    // `key` memastikan form diisi ulang bila data template berganti.
    return <TemplateEditor key={`${template.data.id}-${template.data.version}`} template={template.data} canWrite />;
  }
  if (template.isLoading) return <Skeleton className="h-96 rounded-xl" />;
  return (
    <div className="space-y-3 rounded-xl border border-dashed border-[#D64545]/40 py-12 text-center">
      <p className="text-sm text-[#D64545]">{errorMessage(template.error, "Template tidak ditemukan.")}</p>
      <Button asChild variant="outline">
        <Link href={backHref}>Kembali ke daftar template</Link>
      </Button>
    </div>
  );
}
