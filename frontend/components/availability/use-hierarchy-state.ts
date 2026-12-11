"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

const RETURN_KEY = "availability:return-to";

/** Halaman hierarchy terakhir (path + filter) di tab ini, dipakai tombol kembali di detail unit. */
export function rememberHierarchy(url: string) {
  try {
    sessionStorage.setItem(RETURN_KEY, url);
  } catch {
    // sessionStorage tidak tersedia (mode privat ketat); tombol kembali memakai fallback.
  }
}

/** URL kembali dari detail unit: halaman hierarchy terakhir di proyek yang sama, atau `fallback`. */
export function hierarchyReturnUrl(projectPath: string, fallback: string) {
  try {
    const saved = sessionStorage.getItem(RETURN_KEY);
    if (saved && (saved === projectPath || saved.startsWith(`${projectPath}?`) || saved.startsWith(`${projectPath}/cluster/`))) return saved;
  } catch {
    // abaikan
  }
  return fallback;
}

/**
 * Filter halaman hierarchy yang disimpan di query string, sehingga kembali dari detail unit
 * (atau refresh) membuka posisi yang sama. Nilai default tidak ditulis ke URL.
 */
export function useHierarchyState<T extends Record<string, string>>(defaults: T) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [state, setState] = useState<T>(() => {
    const initial = { ...defaults };
    for (const key of Object.keys(defaults) as (keyof T)[]) {
      const value = searchParams.get(String(key));
      if (value !== null) initial[key] = value as T[keyof T];
    }
    return initial;
  });

  useEffect(() => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(state)) if (value !== defaults[key]) query.set(key, value);
    const text = query.toString();
    const url = text ? `${pathname}?${text}` : pathname;
    rememberHierarchy(url);
    if (text !== searchParams.toString()) router.replace(url, { scroll: false });
    // defaults adalah konstanta per halaman; searchParams sengaja tidak memicu ulang agar tidak berulang.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, pathname]);

  const update = useCallback((patch: Partial<T>) => setState((current) => ({ ...current, ...patch })), []);
  return [state, update] as const;
}
