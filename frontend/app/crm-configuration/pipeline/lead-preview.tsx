"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { PipelineStage } from "@/hooks/use-pipeline-stages";
import { PreviewBoard, PreviewCard } from "./preview-parts";

/** Contoh kartu Lead untuk pratinjau; bukan data asli. */
const SAMPLES = [
  { name: "Rizky Pratama", phone: "0812 3456 7890", product: "Green Sukun", detail: "Meta Ads - Promo Oktober", label: { name: "Hot", color: "#FF1414", icon: "flame" }, sales: "Andi Sales", age: "Hari ini" },
  { name: "Dewi Lestari", phone: "0813 6677 8899", product: "Royal Mutiara", detail: "Website - Open House", label: { name: "warm", color: "#3BC8F7", icon: "users" }, sales: "Sinta Sales", age: "2 hari" },
  { name: "Fajar Hidayat", phone: "0821 3344 5566", product: "Green Sukun", detail: "Walk-in", label: undefined, sales: "Andi Sales", age: "5 hari" },
];

/** Pratinjau kanban Leads: kolom tahapan aktif seperti yang dilihat sales. */
export function LeadPreviewDialog({
  open,
  stages,
  onOpenChange,
}: {
  open: boolean;
  stages: PipelineStage[];
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] gap-4 overflow-hidden p-4 sm:max-w-[min(1400px,95vw)] sm:p-6">
        <DialogHeader>
          <DialogTitle>Preview Pipeline</DialogTitle>
          <DialogDescription>
            Tampilan pipeline Leads dengan urutan dan warna saat ini. Kartu berisi contoh Lead; jumlah di setiap kolom
            adalah jumlah Lead sebenarnya. Tahapan nonaktif tidak ditampilkan.
          </DialogDescription>
        </DialogHeader>
        <PreviewBoard
          stages={stages.filter((stage) => stage.isActive)}
          noun="Lead"
          renderCards={(_stage, accent, shown) =>
            SAMPLES.slice(0, shown).map((sample) => (
              <PreviewCard
                key={sample.name}
                accent={accent}
                name={sample.name}
                phone={sample.phone}
                product={sample.product}
                detail={sample.detail}
                labels={sample.label ? [sample.label] : []}
                sales={sample.sales}
                age={sample.age}
                ageKind="contact"
              />
            ))
          }
        />
      </DialogContent>
    </Dialog>
  );
}
