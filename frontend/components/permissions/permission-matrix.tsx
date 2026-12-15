"use client";

import { ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

export interface MatrixPermission {
  id: string;
  code: string;
  name: string;
  module: string;
  feature: string;
  description: string | null;
}

type CheckState = boolean | "indeterminate";

/** Kelompokkan permission per modul lalu per menu (feature), urutan mengikuti data dari server. */
export function groupPermissions<T extends MatrixPermission>(permissions: T[]) {
  const grouped = new Map<string, Map<string, T[]>>();
  for (const permission of permissions) {
    const features = grouped.get(permission.module) ?? new Map<string, T[]>();
    const items = features.get(permission.feature) ?? [];
    items.push(permission);
    features.set(permission.feature, items);
    grouped.set(permission.module, features);
  }
  return [...grouped.entries()].map(([module, features]) => ({
    module,
    features: [...features.entries()].map(([feature, items]) => ({ feature, items })),
  }));
}

const stateOf = (ids: string[], value: Set<string>): CheckState => {
  const selected = ids.filter((id) => value.has(id)).length;
  if (selected === 0) return false;
  return selected === ids.length ? true : "indeterminate";
};

/**
 * Matriks permission: centang sekaligus per modul, per menu, atau satu per satu.
 * Mode user (`baseline` diisi): permission yang berbeda dari role ditandai "Diubah".
 */
export function PermissionMatrix({
  permissions,
  value,
  onChange,
  baseline,
  disabled,
}: {
  permissions: MatrixPermission[];
  value: Set<string>;
  onChange: (next: Set<string>) => void;
  baseline?: Set<string>;
  disabled?: boolean;
}) {
  const grouped = useMemo(() => groupPermissions(permissions), [permissions]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const allExpanded = grouped.length > 0 && grouped.every(({ module }) => expanded.has(module));
  const toggle = (module: string) => {
    const next = new Set(expanded);
    if (next.has(module)) next.delete(module);
    else next.add(module);
    setExpanded(next);
  };

  const setMany = (ids: string[], checked: boolean) => {
    const next = new Set(value);
    for (const id of ids) {
      if (checked) next.add(id);
      else next.delete(id);
    }
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setExpanded(allExpanded ? new Set() : new Set(grouped.map(({ module }) => module)))}
          className="text-sm font-medium text-[#1980C0] hover:underline"
        >
          {allExpanded ? "Tutup semua" : "Buka semua"}
        </button>
      </div>
      {grouped.map(({ module, features }) => {
        const moduleIds = features.flatMap(({ items }) => items.map((item) => item.id));
        const moduleState = stateOf(moduleIds, value);
        const moduleSelected = moduleIds.filter((id) => value.has(id)).length;
        const open = expanded.has(module);
        return (
          <section key={module} className="overflow-hidden rounded-xl border">
            <div className={cn("flex items-center gap-3 bg-[#F5F9FD] px-4 py-3", open && "border-b")}>
              <Checkbox
                checked={moduleState}
                disabled={disabled}
                onCheckedChange={() => setMany(moduleIds, moduleState !== true)}
                aria-label={`Centang semua permission modul ${module}`}
              />
              <button
                type="button"
                onClick={() => toggle(module)}
                aria-expanded={open}
                className="flex flex-1 items-center gap-3 text-left"
              >
                <span className="flex-1 text-base font-semibold text-[#1980C0]">{module}</span>
                <span className="text-xs text-muted-foreground">
                  {moduleSelected}/{moduleIds.length} aktif
                </span>
                <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-180")} />
              </button>
            </div>
            <div className={cn("divide-y", !open && "hidden")}>
              {features.map(({ feature, items }) => {
                const featureIds = items.map((item) => item.id);
                const featureState = stateOf(featureIds, value);
                return (
                  <div key={`${module}-${feature}`} className="grid gap-3 px-4 py-3 lg:grid-cols-[220px_1fr]">
                    <label className="flex cursor-pointer items-start gap-3 pt-2">
                      <Checkbox
                        checked={featureState}
                        disabled={disabled}
                        onCheckedChange={() => setMany(featureIds, featureState !== true)}
                        aria-label={`Centang semua permission menu ${feature}`}
                      />
                      <span className="text-sm font-semibold">{feature}</span>
                    </label>
                    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                      {items.map((permission) => {
                        const checked = value.has(permission.id);
                        const changed = baseline !== undefined && checked !== baseline.has(permission.id);
                        return (
                          <label
                            key={permission.id}
                            className={cn(
                              "flex min-w-0 cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                              checked ? "border-[#1980C0]/40 bg-[#E5F1FA]/60" : "border-transparent bg-[#F8FAFC] hover:border-[#D8E7F2]",
                              disabled && "cursor-not-allowed opacity-70",
                            )}
                          >
                            <Checkbox
                              checked={checked}
                              disabled={disabled}
                              onCheckedChange={(next) => setMany([permission.id], next === true)}
                              aria-label={permission.name}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                                {permission.name}
                                {changed && (
                                  <span
                                    className="rounded-md bg-[#FFF3DE] px-1.5 py-0.5 text-[10px] font-semibold text-[#B7791F]"
                                    title={checked ? "Diberikan khusus untuk user ini" : "Dicabut khusus untuk user ini"}
                                  >
                                    Diubah
                                  </span>
                                )}
                              </span>
                              <span className="block break-words text-xs text-muted-foreground">{permission.description || permission.code}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
