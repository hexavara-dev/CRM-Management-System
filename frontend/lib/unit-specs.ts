import type { Photo } from "./photos";

/** Spesifikasi unit yang disimpan per varian (`product_attributes`, luas boleh dua desimal). */
export const SPEC_FIELDS = [
  { code: "building_area", name: "Building Area", short: "LB", unit: "m²" },
  { code: "surface_area", name: "Surface Area", short: "LT", unit: "m²" },
  { code: "floors", name: "Floors", short: "Lt" },
  { code: "bedroom", name: "Bedroom", short: "KT" },
  { code: "bathroom", name: "Bathroom", short: "KM" },
  { code: "carport", name: "Carport", short: "CP" },
] as const;

export type UnitSpecification = {
  code: string;
  name: string;
  dataType: "NUMBER" | "STRING";
  unit?: string | null;
};
export type SpecCode = string;
export type SpecValues = Record<string, string>;
export type PriceAdditionDraft = {
  id?: string;
  key: string;
  name: string;
  type: "NOMINAL" | "PERCENTAGE";
  value: string;
  description: string;
};
export const LEGACY_SPECIFICATIONS: UnitSpecification[] = SPEC_FIELDS.map((field) => ({
  code: field.code,
  name: field.name,
  dataType: "NUMBER",
  unit: "unit" in field ? field.unit : null,
}));

/** Varian yang sedang diisi di form; angka disimpan sebagai teks input. */
export type VariantDraft = {
  id?: string;
  key: string;
  name: string;
  code: string;
  stock: string;
  basePrice: string;
  priceAdditions: PriceAdditionDraft[];
  specs: SpecValues;
  photos: Photo[];
};

const specsFrom = (specifications: UnitSpecification[], value: (code: string) => string) =>
  Object.fromEntries(specifications.map(({ code }) => [code, value(code)])) as SpecValues;

/** Varian baru; spesifikasi disalin dari varian lain bila diberikan. */
export function newVariant(
  name = "",
  copyFrom?: VariantDraft,
  specifications: UnitSpecification[] = LEGACY_SPECIFICATIONS,
): VariantDraft {
  return {
    key: crypto.randomUUID(),
    name,
    code: "",
    stock: "",
    basePrice: "",
    priceAdditions: copyFrom?.priceAdditions.map((addition) => ({
      ...addition,
      id: undefined,
      key: crypto.randomUUID(),
    })) ?? [],
    specs: copyFrom
      ? Object.fromEntries(specifications.map(({ code }) => [code, copyFrom.specs[code] ?? ""]))
      : specsFrom(specifications, () => ""),
    photos: [],
  };
}

/** Spesifikasi tersimpan milik satu varian; yang belum ada bernilai 0. */
export function specsOfVariant(
  attributes: { typeVariantId: string | null; value: number; attribute: { code: string } }[],
  typeVariantId: string,
): SpecValues {
  return Object.fromEntries(
    attributes
      .filter((row) => row.typeVariantId === typeVariantId)
      .map((row) => [row.attribute.code, String(row.value)]),
  );
}

/** Luas (bersatuan m²) disimpan dua desimal, jumlah ruang disimpan bulat. */
const roundSpec = (value: number, isArea: boolean) => (isArea ? Math.round(value * 100) / 100 : Math.round(value));

const formatSpec = (value: number) => value.toLocaleString("id-ID", { maximumFractionDigits: 2 });

/** Body `attributes` satu varian; kosong dikirim 0. */
export const specPayload = (
  specs: SpecValues,
  specifications: UnitSpecification[] = LEGACY_SPECIFICATIONS,
) =>
  specifications.reduce<{ name: string; code: string; dataType: "NUMBER" | "STRING"; value: number; unit?: string }[]>((payload, field) => {
    if (field.dataType === "STRING") {
      if (specs[field.code] === "1") {
        payload.push({ name: field.name, code: field.code, dataType: field.dataType, value: 1, ...(field.unit ? { unit: field.unit } : {}) });
      }
      return payload;
    }
    payload.push({
      name: field.name,
      code: field.code,
      dataType: field.dataType,
      value: roundSpec(Number(specs[field.code]) || 0, Boolean(field.unit)),
      ...(field.unit ? { unit: field.unit } : {}),
    });
    return payload;
  }, []);

/** Nilai satu spesifikasi pada beberapa varian: "2", atau rentang "2–3" bila berbeda. */
export function specRange(variants: { specs: SpecValues }[], code: SpecCode): string {
  const values = variants.map(({ specs }) => Number(specs[code]) || 0);
  if (values.length === 0) return "0";
  const min = Math.min(...values);
  const max = Math.max(...values);
  return min === max ? formatSpec(min) : `${formatSpec(min)}–${formatSpec(max)}`;
}

/** Ringkasan satu baris untuk kartu varian tertutup. */
export const specSummary = (specs: SpecValues, specifications: UnitSpecification[] = LEGACY_SPECIFICATIONS) =>
  specifications.filter(({ code, dataType }) => dataType === "STRING" ? specs[code] === "1" : specs[code] !== "")
    .map(({ code, name, dataType, unit }) => dataType === "STRING" ? name : `${name} ${formatSpec(Number(specs[code]))}${unit ? ` ${unit}` : ""}`)
    .join(" · ");
