"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { entityParam } from "@/hooks/use-form-templates";
import { TemplateEditor } from "../template-editor";

export default function NewFormTemplatePage() {
  return (
    <Suspense>
      <NewFormTemplate />
    </Suspense>
  );
}

/** `?entity=deal` membuat template form Deal; selain itu template form Lead. */
function NewFormTemplate() {
  const { user } = useAuth();
  const entity = entityParam(useSearchParams().get("entity"));
  return <TemplateEditor key={entity} entity={entity} canWrite={user?.role === "owner"} />;
}
