"use client";

import type { ComponentType } from "react";
import FinanceExpenseCategoriesPage from "@/app/cost/finance/expense-categories/page";
import CostMasterPage from "@/app/cost/master/page";
import FormTemplatePage from "@/app/crm-configuration/form-template/page";
import LeadsActivityPage from "@/app/crm-configuration/leads-activity/page";
import LeadsArchiveCategoryPage from "@/app/crm-configuration/leads-archive-category/page";
import LeadsLabelPage from "@/app/crm-configuration/leads-label/page";
import LeadsSourcePage from "@/app/crm-configuration/leads-source/page";
import { PipelineConfigPage } from "@/app/crm-configuration/pipeline/pipeline-config-page";
import FacilitiesPage from "@/app/product-configuration/facilities/page";
import SpecificationsPage from "@/app/specifications/page";
import { TEMPLATE_SECTIONS } from "@/lib/template-sections";
import { TemplateConfig, TemplateFrame } from "./template-frame";

/** Halaman konfigurasi yang sudah ada, dipakai ulang di template. */
const PAGES: Record<string, ComponentType> = {
  "leads-pipeline": () => <PipelineConfigPage entity="lead" />,
  "deals-pipeline": () => <PipelineConfigPage entity="deal" />,
  "leads-label": LeadsLabelPage,
  "leads-source": LeadsSourcePage,
  "leads-activity": LeadsActivityPage,
  "leads-archive-category": LeadsArchiveCategoryPage,
  "form-template": FormTemplatePage,
  specifications: SpecificationsPage,
  facilities: FacilitiesPage,
  "cost-master": CostMasterPage,
  "expense-categories": FinanceExpenseCategoriesPage,
};

/** Satu bagian halaman Atur Template (dipilih dari sidebar). */
export function TemplateSectionPage({ categoryId, value }: { categoryId: string; value: string }) {
  const section = TEMPLATE_SECTIONS.find((item) => item.value === value);
  const Page = PAGES[value];
  return (
    <TemplateFrame categoryId={categoryId} section={section?.label}>
      {() =>
        section && Page ? (
          <TemplateConfig categoryId={categoryId} title={section.title} hidden={section.hidden}>
            <Page />
          </TemplateConfig>
        ) : (
          <p className="p-4 py-12 text-center text-sm text-muted-foreground">Bagian template tidak ditemukan.</p>
        )
      }
    </TemplateFrame>
  );
}
