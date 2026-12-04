import type { CreateProjectPayload } from "@/hooks/use-projects";
import { photoOrder } from "../../../lib/photos";
import { LEGACY_SPECIFICATIONS, specPayload, type UnitSpecification } from "../../../lib/unit-specs";
import { flattenLocationTree, type LocationNode } from "./location-tree";
import type { UnitItem } from "./hierarchy-step";
import type { ProjectInfo } from "./preview-step";
import type { UnitType } from "./unit-type-step";

const ROOT = "root";
/** Status unit yang boleh diatur dari hierarki (sama dengan UnitStatusSelect). */
const MANUAL_STATUS: Record<string, "AVAILABLE" | "SOLD" | "BLOCKED"> = { Available: "AVAILABLE", Sold: "SOLD", Blocked: "BLOCKED" };

/** Level pada pohon lokasi -> enum `product_categories.type` di backend. */
const LEVEL_TYPE: Record<string, CreateProjectPayload["locations"][number]["type"]> = {
  cluster: "CLUSTER",
  zone: "ZONE",
  block: "BLOCK",
  tower: "TOWER",
  floor: "FLOOR",
};

/** Isian lokasi step 1 -> kolom `products`; yang kosong tidak dikirim. */
const LOCATION_FIELDS = ["province", "city", "subdistrict", "village", "address", "postalCode", "mapsUrl"] as const;

/** Menyusun body `POST /api/products` dari state wizard. Melempar Error berisi pesan untuk user. */
export function buildProjectPayload(input: {
  info: ProjectInfo;
  unitTypes: UnitType[];
  nodes: LocationNode[];
  units: UnitItem[];
  facilityAttributeIds?: string[];
  includeEmpty?: boolean;
  specifications?: UnitSpecification[];
}): CreateProjectPayload {
  const { info, unitTypes, nodes, units } = input;

  const names = unitTypes.map((t) => t.name.trim());
  if (new Set(names).size !== names.length) throw new Error("Nama unit type tidak boleh sama.");

  const variants = unitTypes.map((t) => ({
    ...(t.id ? { id: t.id } : {}),
    name: t.name.trim(),
    mediaOrder: photoOrder(t.photos),
    typeVariants: t.variants.map((option) => ({
      ...(option.id ? { id: option.id } : {}),
      name: option.name.trim(),
      ...(option.code.trim() ? { code: option.code.trim() } : {}),
      basePrice: Math.round(Number(option.basePrice) || 0),
      stock: Math.round(Number(option.stock) || 0),
      priceAdditions: option.priceAdditions.map((addition, index) => ({
        ...(addition.id ? { id: addition.id } : {}),
        name: addition.name.trim(),
        type: addition.type,
        value: Number(addition.value) || 0,
        ...(addition.description.trim() ? { description: addition.description.trim() } : {}),
        sortOrder: index,
      })),
      attributes: specPayload(option.specs, input.specifications ?? LEGACY_SPECIFICATIONS),
      mediaOrder: photoOrder(option.photos),
    })),
  }));

  const flatNodes = flattenLocationTree(nodes);
  const locations = flatNodes.map((n) => {
    const type = LEVEL_TYPE[n.level.trim().toLowerCase()];
    if (!type) throw new Error(`Level "${n.level}" belum didukung.`);
    return { ...(n.persistedId ? { id: n.persistedId } : {}), key: n.id, parentKey: n.parentId === ROOT ? null : n.parentId, name: n.name, type };
  });

  const payloadUnits = units.map((u) => {
    const variantIndex = names.indexOf(u.type.trim());
    if (variantIndex < 0) throw new Error(`Unit ${u.code}: tipe "${u.type}" tidak ada di Unit Type.`);
    const typeVariantIndex = unitTypes[variantIndex]?.variants.findIndex((option) => option.key === u.typeVariantKey) ?? -1;
    if (typeVariantIndex < 0) throw new Error(`Unit ${u.code}: varian "${u.typeVariantName}" tidak ada pada ${u.type}.`);
    return {
      ...(u.persistedId ? { id: u.persistedId } : {}),
      code: u.code,
      variantIndex,
      typeVariantIndex,
      // Unit yang menempel di akar (tanpa node) memakai akar proyek di backend.
      ...(flatNodes.some((n) => n.id === u.locationId) ? { locationKey: u.locationId } : {}),
      // Hanya status yang boleh diatur dari hierarki yang dikirim; status lain berubah lewat reservasi/deal.
      ...(MANUAL_STATUS[u.status] ? { status: MANUAL_STATUS[u.status] } : {}),
    };
  });

  return {
    name: info.name.trim(),
    ...(input.includeEmpty || info.description.trim() ? { description: info.description.trim() } : {}),
    ...Object.fromEntries(
      LOCATION_FIELDS.filter((k) => input.includeEmpty || info[k].trim()).map((k) => [k, info[k].trim()]),
    ),
    isActive: info.status !== "Inactive",
    facilityAttributeIds: input.facilityAttributeIds ?? [],
    variants,
    locations,
    units: payloadUnits,
  };
}
