// Cek cepat penyusun payload simpan proyek. Jalankan: npx tsx app/projects/create/build-payload.check.ts
import assert from "node:assert/strict";
import { buildProjectPayload } from "./build-payload";
import { nestLocationNodes } from "./location-tree";

const info = { name: " Citraland ", status: "Inactive", description: "", province: "Jawa Timur", city: "Malang", subdistrict: " Bululawang ", village: "", address: "", postalCode: "", mapsUrl: "", siteplanImg: "" };
const type36 = { name: "Type 36", photos: [{ key: "a", id: "m-1", url: "x" }, { key: "b", url: "y", file: {} as File }], variants: [{ key: "standard", name: "Standard", code: "", stock: "3", basePrice: "350000000", priceAdditions: [], specs: { building_area: "36.456", surface_area: "", floors: "1", bedroom: "2", bathroom: "1", carport: "" }, photos: [{ key: "c", url: "z", file: {} as File }, { key: "d", id: "m-2", url: "x" }] }] };
const nodes = [
  { id: "n1", name: "Cluster A", level: "Cluster", children: [
    { id: "n2", name: "Block A", level: "Block", children: [] },
  ] },
];
const units = [{ id: "u1", locationId: "n2", code: "A-01", type: "Type 36", typeVariantKey: "standard", typeVariantName: "Standard", status: "Reserved" }];

const payload = buildProjectPayload({ info, unitTypes: [type36], nodes, units });
assert.equal(payload.name, "Citraland");
assert.equal(payload.isActive, false); // Inactive -> false
assert.equal("description" in payload, false); // kosong tidak dikirim
assert.deepEqual([payload.province, payload.city, payload.subdistrict], ["Jawa Timur", "Malang", "Bululawang"]); // di-trim
assert.equal("village" in payload, false);
assert.deepEqual(payload.variants[0].typeVariants[0].attributes.map((a) => [a.code, a.value]), [
  ["building_area", 36.46], // dua desimal
  ["surface_area", 0], // kosong dikirim 0
  ["floors", 1],
  ["bedroom", 2],
  ["bathroom", 1],
  ["carport", 0],
]);
const configuredPayload = buildProjectPayload({
  info,
  unitTypes: [{ ...type36, variants: [{ ...type36.variants[0], specs: { ...type36.variants[0].specs, has_garage: "1" } }] }],
  nodes,
  units: [],
  specifications: [
    { code: "building_area", name: "Luas Bangunan", dataType: "NUMBER" as const, unit: "m²" },
    { code: "has_garage", name: "Garasi", dataType: "STRING" as const },
  ],
});
assert.deepEqual(configuredPayload.variants[0].typeVariants[0].attributes.map((a) => [a.code, a.value]), [
  ["building_area", 36.46],
  ["has_garage", 1],
]);
assert.deepEqual(payload.variants[0].mediaOrder, ["m-1", "new:0"]);
assert.deepEqual(payload.variants[0].typeVariants[0].mediaOrder, ["new:0", "m-2"]);
assert.equal("attributes" in payload.variants[0], false); // spesifikasi hanya di varian
assert.deepEqual(payload.locations, [
  { key: "n1", parentKey: null, name: "Cluster A", type: "CLUSTER" },
  { key: "n2", parentKey: "n1", name: "Block A", type: "BLOCK" },
]);
assert.deepEqual(payload.units, [{ code: "A-01", variantIndex: 0, typeVariantIndex: 0, locationKey: "n2" }]); // Reserved tidak dikirim
const emptyStructure = buildProjectPayload({ info, unitTypes: [type36], nodes: [], units: [] });
assert.deepEqual(emptyStructure.locations, []);
assert.deepEqual(emptyStructure.units, []);
const rootUnit = buildProjectPayload({
  info,
  unitTypes: [type36],
  nodes: [],
  units: [{ ...units[0], locationId: "root", status: "Available" }],
});
assert.deepEqual(rootUnit.units, [{ code: "A-01", variantIndex: 0, typeVariantIndex: 0, status: "AVAILABLE" }]);
const nestedExisting = nestLocationNodes([
  { id: "n1", parentId: "project-1", name: "Cluster A", level: "Cluster" },
  { id: "n2", parentId: "n1", name: "Block A", level: "Block" },
], "project-1");
assert.equal(nestedExisting[0]?.children[0]?.name, "Block A");
// Tanda "sudah terjual" manual dikirim, termasuk pembatalannya.
assert.deepEqual(
  buildProjectPayload({ info, unitTypes: [type36], nodes, units: [{ ...units[0], status: "Sold" }, { ...units[0], id: "u2", code: "A-02", status: "Available" }, { ...units[0], id: "u3", code: "A-03", status: "Blocked" }] }).units.map((u) => u.status),
  ["SOLD", "AVAILABLE", "BLOCKED"],
);

assert.throws(() => buildProjectPayload({ info, unitTypes: [type36], nodes: [{ ...nodes[0], level: "Room" }], units: [] }), /belum didukung/);
assert.throws(() => buildProjectPayload({ info, unitTypes: [type36, type36], nodes, units }), /tidak boleh sama/);
assert.throws(() => buildProjectPayload({ info, unitTypes: [type36], nodes, units: [{ ...units[0], type: "Type 99" }] }), /tidak ada di Unit Type/);

console.info("build-payload OK");
