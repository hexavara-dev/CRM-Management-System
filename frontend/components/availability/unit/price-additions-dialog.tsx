"use client";

import { CirclePlus, Layers } from "lucide-react";
import { useState } from "react";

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

const HEAD = "px-4 py-2.5 text-xs font-semibold text-[#475467]";
const CELL = "px-4 py-2.5";

function Section({
  icon,
  title,
  tone,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  tone: string;
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-[#D9E0E7]">
      <div
        className={`flex items-center gap-2.5 px-4 py-2.5 text-sm font-bold text-[#101828] ${tone}`}
      >
        {icon}
        {title}
      </div>
      <div className="overflow-x-auto">{children}</div>
    </div>
  );
}

function TotalRow({ label, value }: { label: string; value: number }) {
  return (
    <tfoot className="border-t border-[#D9E0E7] bg-[#F3F7FE] font-semibold text-[#101828]">
      <tr>
        <td colSpan={3} className={`${CELL} text-right`}>
          {label}
        </td>
        <td className={`${CELL} text-right text-[#075bea]`}>
          {formatRupiah(value)}
        </td>
        <td />
      </tr>
    </tfoot>
  );
}

export function PriceAdditionsDialog({ unit }: { unit: UnitDetail }) {
  const [open, setOpen] = useState(false);
  const total = unit.priceAdditions.reduce(
    (sum, addition) =>
      sum + additionAmount(unit, addition.value, addition.type),
    0,
  );

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-9 shrink-0 rounded-lg border-[#1684ff] text-[#126df5] shadow-none hover:bg-[#f2f7ff] hover:text-[#126df5]"
            onClick={() => setOpen(true)}
            aria-label="Lihat detail komponen biaya"
          >
            <Layers className="size-5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Detail komponen biaya</TooltipContent>
      </Tooltip>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[90vh] flex-col overflow-hidden sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Detail Harga Jual Unit</DialogTitle>
            <DialogDescription>
              Rincian komponen harga jual untuk unit {unit.type} -{" "}
              {unit.variant}.
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 space-y-4 overflow-y-auto">
            <Section
              icon={<Layers className="size-5 text-[#2563eb]" />}
              title="Harga Dasar"
              tone="bg-[#e9f2ff]"
            >
              <table className="w-full min-w-[620px] text-sm">
                <thead className="text-left">
                  <tr>
                    <th className={HEAD}>Komponen Harga</th>
                    <th className={HEAD}>Tipe</th>
                    <th className={`${HEAD} text-right`}>Nilai</th>
                    <th className={`${HEAD} text-right`}>Total</th>
                    <th className={HEAD}>Keterangan</th>
                  </tr>
                </thead>
                <tbody className="text-[#344054]">
                  <tr className="border-t border-[#EAECF0]">
                    <td className={`${CELL} font-medium text-[#101828]`}>
                      Harga Jual Dasar
                    </td>
                    <td className={CELL}>Nominal</td>
                    <td className={`${CELL} text-right`}>
                      {formatRupiah(unit.basePrice)}
                    </td>
                    <td className={`${CELL} text-right font-medium`}>
                      {formatRupiah(unit.basePrice)}
                    </td>
                    <td className={`${CELL} text-[#667085]`}>-</td>
                  </tr>
                  {unit.adjustedBasePrice !== unit.basePrice && (
                    <tr className="border-t border-[#EAECF0]">
                      <td className={`${CELL} font-medium text-[#101828]`}>
                        Penyesuaian Harga
                      </td>
                      <td className={CELL}>Nominal</td>
                      <td className={`${CELL} text-right`}>
                        {formatRupiah(unit.adjustedBasePrice - unit.basePrice)}
                      </td>
                      <td className={`${CELL} text-right font-medium`}>
                        {formatRupiah(unit.adjustedBasePrice - unit.basePrice)}
                      </td>
                      <td className={`${CELL} text-[#667085]`}>
                        Dari Pricing Management
                      </td>
                    </tr>
                  )}
                </tbody>
                <TotalRow label="Total Harga Dasar" value={unit.adjustedBasePrice} />
              </table>
            </Section>

            <Section
              icon={<CirclePlus className="size-5 text-[#2563eb]" />}
              title="Biaya Tambahan"
              tone="bg-[#efedff]"
            >
              <table className="w-full min-w-[620px] text-sm">
                <thead className="text-left">
                  <tr>
                    <th className={HEAD}>Komponen Biaya</th>
                    <th className={HEAD}>Tipe</th>
                    <th className={`${HEAD} text-right`}>Nilai</th>
                    <th className={`${HEAD} text-right`}>Total</th>
                    <th className={HEAD}>Keterangan</th>
                  </tr>
                </thead>
                <tbody className="text-[#344054]">
                  {unit.priceAdditions.length === 0 ? (
                    <tr className="border-t border-[#EAECF0]">
                      <td
                        colSpan={5}
                        className={`${CELL} text-center text-[#667085]`}
                      >
                        Tidak ada biaya tambahan untuk tipe unit ini.
                      </td>
                    </tr>
                  ) : (
                    unit.priceAdditions.map((addition) => (
                      <tr
                        key={addition.id}
                        className="border-t border-[#EAECF0]"
                      >
                        <td className={`${CELL} font-medium text-[#101828]`}>
                          {addition.name}
                        </td>
                        <td className={CELL}>
                          {addition.type === "PERCENTAGE"
                            ? "Persentase"
                            : "Nominal"}
                        </td>
                        <td className={`${CELL} text-right`}>
                          {addition.type === "PERCENTAGE"
                            ? `${addition.value}%`
                            : formatRupiah(addition.value)}
                        </td>
                        <td className={`${CELL} text-right font-medium`}>
                          {formatRupiah(
                            additionAmount(
                              unit,
                              addition.value,
                              addition.type,
                            ),
                          )}
                        </td>
                        <td className={`${CELL} text-[#667085]`}>
                          {addition.description || "-"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <TotalRow label="Total Biaya Tambahan" value={total} />
              </table>
            </Section>

            <div className="flex items-center justify-center gap-6 rounded-lg bg-[#e9f2ff] px-4 py-4">
              <span className="text-base font-bold text-[#101828]">
                Total Harga Jual Final
              </span>
              <span className="h-7 w-px bg-[#2563eb]/50" />
              <span className="text-2xl font-bold text-[#075bea]">
                {formatRupiah(unit.finalPrice)}
              </span>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
