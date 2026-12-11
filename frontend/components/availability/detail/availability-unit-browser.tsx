"use client";

import { Grid2X2, List, MapIcon, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { ClusterUnitList } from "@/components/availability/cluster/unit-list";
import { AvailabilityUnitBoard } from "@/components/availability/detail/availability-unit-board";
import type {
  ClusterUnit,
  ClusterView,
} from "@/components/availability/cluster/types";
import { formatHierarchyLevel } from "@/components/availability/cluster/format";
import { SimplePagination } from "@/components/availability/simple-pagination";
import { useHierarchyState } from "@/components/availability/use-hierarchy-state";
import type { ClusterAvailability } from "@/components/availability/detail/types";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 12;
/** Filter yang disimpan di URL; group kosong = grup pertama. */
const FILTER_DEFAULTS = { byType: "0", group: "", child: "all", type: "all", variant: "all", q: "", view: "grid", page: "1" };

// Card dan tabel memakai ClusterUnitList; map menampilkan denah site plan.
type UnitBrowserView = ClusterView | "map";

type AvailabilityUnitBrowserProps = {
  availabilityId: string;
  rootCode: string;
  groups: ClusterAvailability[];
  hierarchyGroups: ClusterAvailability[];
  units: ClusterUnit[];
  siteplanImage: string | null;
};

function uniqueSorted(values: string[]) {
  return [...new Set(values)].sort((left, right) =>
    left.localeCompare(right, "id"),
  );
}

export function AvailabilityUnitBrowser({
  availabilityId,
  rootCode,
  groups,
  hierarchyGroups,
  units,
  siteplanImage,
}: AvailabilityUnitBrowserProps) {
  // Filter disimpan di URL agar kembali dari detail unit membuka posisi yang sama.
  const [filters, setFilters] = useHierarchyState(FILTER_DEFAULTS);
  const firstGroupId = groups[0]?.id ?? "all";
  const byType = filters.byType === "1";
  const selectedGroupId = filters.group && groups.some((group) => group.id === filters.group) ? filters.group : firstGroupId;
  const selectedChildId = filters.child;
  const selectedType = filters.type;
  const selectedVariant = filters.variant;
  const search = filters.q;
  const view = (["grid", "list", "map"].includes(filters.view) ? filters.view : "grid") as UnitBrowserView;
  const page = Math.max(1, Number(filters.page) || 1);
  const setByType = (value: boolean) => setFilters({ byType: value ? "1" : "0" });
  const setSelectedGroupId = (value: string) => setFilters({ group: value });
  const setSelectedChildId = (value: string) => setFilters({ child: value });
  const setSelectedType = (value: string) => setFilters({ type: value });
  const setSelectedVariant = (value: string) => setFilters({ variant: value });
  const setSearch = (value: string) => setFilters({ q: value });
  const setView = (value: UnitBrowserView) => setFilters({ view: value });
  const setPage = (value: number) => setFilters({ page: String(value) });
  const [searchOpen, setSearchOpen] = useState(Boolean(filters.q));
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

  const childGroups = useMemo(
    () => hierarchyGroups.filter((group) => group.parentId === selectedGroupId),
    [hierarchyGroups, selectedGroupId],
  );
  const types = useMemo(
    () => uniqueSorted(units.map((unit) => unit.type)),
    [units],
  );
  const variants = useMemo(
    () =>
      uniqueSorted(
        units
          .filter(
            (unit) => selectedType === "all" || unit.type === selectedType,
          )
          .map((unit) => unit.variant),
      ),
    [selectedType, units],
  );

  const childLabel = childGroups[0]
    ? formatHierarchyLevel(childGroups[0].level)
    : "Blok";

  const filteredUnits = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("id-ID");
    return units.filter((unit) => {
      const matchesLocation =
        selectedGroupId === "all" ||
        unit.locationPathIds.includes(selectedGroupId);
      const matchesChild =
        selectedChildId === "all" ||
        unit.locationPathIds.includes(selectedChildId);
      const matchesType = selectedType === "all" || unit.type === selectedType;
      const matchesVariant =
        selectedVariant === "all" || unit.variant === selectedVariant;
      const matchesSearch =
        !query ||
        [unit.code, unit.type, unit.variant, unit.location]
          .join(" ")
          .toLocaleLowerCase("id-ID")
          .includes(query);

      return (
        (byType
          ? matchesType && matchesVariant
          : matchesLocation && matchesChild) && matchesSearch
      );
    });
  }, [
    byType,
    search,
    selectedChildId,
    selectedGroupId,
    selectedType,
    selectedVariant,
    units,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredUnits.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * PAGE_SIZE;
  const pagedUnits = filteredUnits.slice(start, start + PAGE_SIZE);

  const changeMode = (nextByType: boolean) => {
    setByType(nextByType);
    setPage(1);
  };

  return (
    <section className="rounded-xl border border-[#D9E8F7] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.03)] sm:p-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-base font-bold text-[#182B49]">Daftar Unit</h2>
          <p className="mt-0.5 text-xs text-[#667085]">
            Pilih {byType ? "tipe dan variasi" : "cluster dan blok"} untuk
            menyaring daftar unit.
          </p>
        </div>

        <div className="flex w-fit items-center gap-2">
          <label
            htmlFor="availability-type-filter"
            className="cursor-pointer text-xs font-semibold text-[#344054]"
          >
            Cari berdasarkan tipe
          </label>
          <Switch
            id="availability-type-filter"
            checked={byType}
            onCheckedChange={changeMode}
            aria-label="Cari unit berdasarkan tipe"
          />
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {byType ? (
          <div className="flex min-w-0 gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                setSelectedType("all");
                setSelectedVariant("all");
                setPage(1);
              }}
              className={cn(
                "h-8 shrink-0 rounded-full border px-3.5 text-[11px] font-semibold transition-colors",
                selectedType === "all"
                  ? "border-[#1980C0] bg-[#1980C0] text-white"
                  : "border-[#D9E0E7] bg-white text-[#475467] hover:bg-[#F5FAFE]",
              )}
            >
              Semua Tipe
            </button>
            {types.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => {
                  setSelectedType(type);
                  setSelectedVariant("all");
                  setPage(1);
                }}
                className={cn(
                  "h-8 shrink-0 rounded-full border px-3.5 text-[11px] font-semibold transition-colors",
                  selectedType === type
                    ? "border-[#1980C0] bg-[#1980C0] text-white"
                    : "border-[#D9E0E7] bg-white text-[#475467] hover:bg-[#F5FAFE]",
                )}
              >
                {type}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex min-w-0 gap-2 overflow-x-auto pb-1">
            {groups.map((group) => (
              <button
                key={group.id}
                type="button"
                onClick={() => {
                  setSelectedGroupId(group.id);
                  setSelectedChildId("all");
                  setPage(1);
                }}
                className={cn(
                  "h-8 shrink-0 rounded-full border px-3.5 text-[11px] font-semibold transition-colors",
                  selectedGroupId === group.id
                    ? "border-[#1980C0] bg-[#1980C0] text-white"
                    : "border-[#D9E0E7] bg-white text-[#475467] hover:bg-[#F5FAFE]",
                )}
              >
                {group.name}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2">
            <Select
              value={byType ? selectedVariant : selectedChildId}
              onValueChange={(value) => {
                if (byType) setSelectedVariant(value);
                else setSelectedChildId(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full rounded-lg border-[#D9E0E7] text-xs sm:w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {byType ? "Semua Variasi" : `Semua ${childLabel}`}
                </SelectItem>
                {(byType ? variants : childGroups).map((item) => {
                  const value = typeof item === "string" ? item : item.id;
                  const label = typeof item === "string" ? item : item.name;
                  return (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
            {searchOpen ? (
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-[#667085]" />
                <Input
                  ref={searchRef}
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Cari nomor unit..."
                  className="h-9 pl-8 pr-8 text-xs"
                />
                <button
                  type="button"
                  aria-label="Tutup pencarian"
                  onClick={() => {
                    setSearch("");
                    setSearchOpen(false);
                    setPage(1);
                  }}
                  className="absolute top-1/2 right-1.5 grid size-6 -translate-y-1/2 place-items-center rounded text-[#667085] hover:bg-[#F2F4F7]"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                aria-label="Cari unit"
                onClick={() => setSearchOpen(true)}
                className="grid size-9 place-items-center rounded-lg border border-[#7BBEFF] bg-white text-[#1980C0] hover:bg-[#EEF7FF]"
              >
                <Search className="size-4" />
              </button>
            )}
          </div>

          <div className="ml-auto flex items-center gap-2">
            <div className="flex overflow-hidden rounded-lg border border-[#D9E0E7]">
              <button
                type="button"
                aria-label="Tampilan kartu"
                aria-pressed={view === "grid"}
                onClick={() => setView("grid")}
                className={cn(
                  "grid size-9 place-items-center",
                  view === "grid"
                    ? "bg-[#E8F4FF] text-[#1980C0]"
                    : "bg-white text-[#667085] hover:bg-[#F5FAFE]",
                )}
              >
                <Grid2X2 className="size-4" />
              </button>
              <button
                type="button"
                aria-label="Tampilan tabel"
                aria-pressed={view === "list"}
                onClick={() => setView("list")}
                className={cn(
                  "grid size-9 place-items-center border-l border-[#D9E0E7]",
                  view === "list"
                    ? "bg-[#E8F4FF] text-[#1980C0]"
                    : "bg-white text-[#667085] hover:bg-[#F5FAFE]",
                )}
              >
                <List className="size-4" />
              </button>
              <button
                type="button"
                aria-label="Tampilan map"
                aria-pressed={view === "map"}
                onClick={() => setView("map")}
                className={cn(
                  "grid size-9 place-items-center border-l border-[#D9E0E7]",
                  view === "map"
                    ? "bg-[#E8F4FF] text-[#1980C0]"
                    : "bg-white text-[#667085] hover:bg-[#F5FAFE]",
                )}
              >
                <MapIcon className="size-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {view === "map" && pagedUnits.length > 0 ? (
        <AvailabilityUnitBoard
          units={pagedUnits}
          availabilityId={availabilityId}
          clusterId={rootCode}
          siteplanImage={siteplanImage}
        />
      ) : (
        <ClusterUnitList
          units={pagedUnits}
          view={view === "map" ? "grid" : view}
          availabilityId={availabilityId}
          clusterId={rootCode}
        />
      )}

      {filteredUnits.length > 0 && (
        <SimplePagination
          page={currentPage}
          pageSize={PAGE_SIZE}
          total={filteredUnits.length}
          itemLabel="unit"
          onPageChange={setPage}
        />
      )}
    </section>
  );
}
