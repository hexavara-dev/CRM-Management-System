"use client";

import { Layers } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatRupiah } from "./format";
import type { UnitDetail } from "./types";

function additionAmount(
  unit: UnitDetail,
  value: number,
  type: "NOMINAL" | "PERCENTAGE",
) {
  return type === "PERCENTAGE" ? (unit.basePrice * value) / 100 : value;
}

export function PriceAdditionsDialog({ unit }: { unit: UnitDetail }) {
  const [open, setOpen] = useState(false);
  const total = unit.priceAdditions.reduce(
    (sum, addition) =>
      sum + additionAmount(unit, addition.value, addition.type),
    0,
  );

  const showAdditions = () => {
    if (!unit.priceAdditions.length) {
      toast.info("Tidak ada biaya tambahan untuk tipe unit ini.");
      return;
    }
    setOpen(true);
  };

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-7 shrink-0 rounded-md border-[#1684ff] text-[#126df5] shadow-none hover:bg-[#f2f7ff] hover:text-[#126df5]"
            onClick={showAdditions}
            aria-label="Lihat biaya tambahan"
          >
            <Layers className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Lihat biaya tambahan</TooltipContent>
      </Tooltip>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-hidden sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Biaya Tambahan Unit</DialogTitle>
            <DialogDescription>
              Komponen biaya referensi untuk tipe {unit.type} - {unit.variant}.
            </DialogDescription>
          </DialogHeader>

          <div className="overflow-auto rounded-lg border border-[#D9E0E7]">
            <table className="w-full min-w-[620px] text-sm">
              <thead className="bg-[#F8FAFC] text-left text-xs font-semibold text-[#475467]">
                <tr>
                  <th className="px-3 py-2.5">Komponen Biaya</th>
                  <th className="px-3 py-2.5">Tipe</th>
                  <th className="px-3 py-2.5 text-right">Nilai</th>
                  <th className="px-3 py-2.5 text-right">Total</th>
                  <th className="px-3 py-2.5">Keterangan</th>
                </tr>
              </thead>
              <tbody className="text-[#344054]">
                {unit.priceAdditions.map((addition) => (
                  <tr key={addition.id} className="border-t border-[#EAECF0]">
                    <td className="px-3 py-3 font-medium text-[#101828]">
                      {addition.name}
                    </td>
                    <td className="px-3 py-3">
                      {addition.type === "PERCENTAGE"
                        ? "Persentase"
                        : "Nominal"}
                    </td>
                    <td className="px-3 py-3 text-right">
                      {addition.type === "PERCENTAGE"
                        ? `${addition.value}%`
                        : formatRupiah(addition.value)}
                    </td>
                    <td className="px-3 py-3 text-right font-medium">
                      {formatRupiah(
                        additionAmount(unit, addition.value, addition.type),
                      )}
                    </td>
                    <td className="px-3 py-3 text-[#667085]">
                      {addition.description || "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-[#D9E0E7] bg-[#F8FAFC] font-semibold text-[#101828]">
                <tr>
                  <td colSpan={3} className="px-3 py-3 text-right">
                    Total biaya tambahan
                  </td>
                  <td className="px-3 py-3 text-right text-[#075bea]">
                    {formatRupiah(total)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="text-xs text-[#667085]">
            Persentase dihitung dari harga dasar {formatRupiah(unit.basePrice)}.
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
