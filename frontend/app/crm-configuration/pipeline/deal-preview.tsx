"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { PipelineStage } from "@/hooks/use-pipeline-stages";
import { formatRupiahCompact } from "@/lib/helper";
import { PreviewBoard, PreviewCard } from "./preview-parts";

/** Contoh kartu Deal untuk pratinjau; bukan data asli. */
const SAMPLES = [
  { name: "Hendra Wijaya", phone: "0812 3456 7890", product: "Royal Mutiara", detail: "Unit A-12 · KPR · BRI", price: 1_200_000_000, sales: "Andi Sales", age: "Hari ini" },
  { name: "Rizal Hidayat", phone: "0812 1122 3344", product: "Green Harmony", detail: "Unit C-07 · Tunai", price: 1_150_000_000, sales: "Sinta Sales", age: "3 hari" },
  { name: "Intan Sari", phone: "0821 3344 5566", product: "Green Sukun", detail: "Unit B-11 · KPR Syariah · BSI", price: 950_000_000, sales: "Andi Sales", age: "4 hari" },
];

/** Pratinjau kanban Deals: kolom tahapan aktif seperti yang dilihat sales. */
export function DealPreviewDialog({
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
            Tampilan pipeline Deals dengan urutan dan warna saat ini. Kartu dan total nilai berisi contoh Deal; jumlah di
            setiap kolom adalah jumlah Deal sebenarnya. Tahapan nonaktif tidak ditampilkan.
          </DialogDescription>
        </DialogHeader>
        <PreviewBoard
          stages={stages.filter((stage) => stage.isActive)}
          noun="Deal"
          subtitle={(_stage, shown) => formatRupiahCompact(SAMPLES.slice(0, shown).reduce((sum, sample) => sum + sample.price, 0))}
          renderCards={(_stage, accent, shown) =>
            SAMPLES.slice(0, shown).map((sample) => (
              <PreviewCard
                key={sample.name}
                accent={accent}
                name={sample.name}
                phone={sample.phone}
                product={sample.product}
                detail={sample.detail}
                amount={formatRupiahCompact(sample.price)}
                sales={sample.sales}
                age={sample.age}
                ageKind="update"
              />
            ))
          }
        />
      </DialogContent>
    </Dialog>
  );
}
