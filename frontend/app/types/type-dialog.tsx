"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { duplicateVariantName, TYPE_DIALOG_CLASS, TYPE_FORM_CLASS, VariantEditor } from "@/components/projects/variant-editor";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { PhotoPicker } from "@/components/projects/photo-picker";
import type { Photo } from "@/lib/photos";
import { toast } from "sonner";
import {
  type ProjectTypeRow,
  useCreateProjectType,
  useUpdateProjectType,
} from "@/hooks/use-project-types";
import { useAttributeDefinitions } from "@/hooks/use-attribute-definitions";
import { newVariant, type UnitSpecification, type VariantDraft } from "@/lib/unit-specs";
import { useState } from "react";

type ProjectOption = { id: string; name: string };

function TypeForm({
  projects,
  initial,
  onClose,
  specifications,
}: {
  projects: ProjectOption[];
  initial: ProjectTypeRow | null;
  onClose: () => void;
  specifications: UnitSpecification[];
}) {
  const createType = useCreateProjectType();
  const updateType = useUpdateProjectType();
  const [projectId, setProjectId] = useState(initial?.projectId ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [variants, setVariants] = useState<VariantDraft[]>(() =>
    initial
      ? initial.typeVariants.map((option) => ({
          id: option.id,
          key: option.id ?? crypto.randomUUID(),
          name: option.name,
          code: option.code ?? "",
          stock: String(option.stock),
          basePrice: String(option.basePrice),
          priceAdditions: option.priceAdditions.map((addition) => ({ id: addition.id, key: addition.id ?? crypto.randomUUID(), name: addition.name, type: addition.type, value: String(addition.value), description: addition.description ?? "" })),
          specs: option.specs,
          photos: option.photos,
        }))
      : [newVariant("Default", undefined, specifications)],
  );
  const savedVariant = (variant: VariantDraft) => initial?.typeVariants.find((option) => option.id === variant.id);
  const [photos, setPhotos] = useState<Photo[]>(initial?.photos ?? []);
  const pending = createType.isPending || updateType.isPending;

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const duplicate = duplicateVariantName(variants);
    if (duplicate) {
      toast.error(duplicate);
      return;
    }
    const payload = {
      projectId,
      name,
      typeVariants: variants.map((variant) => {
        const saved = variant.id ? savedVariant(variant) : undefined;
        const basePrice = Number(variant.basePrice);
        return {
          ...(variant.id ? { id: variant.id } : {}),
          name: variant.name.trim(),
          code: variant.code || null,
          basePrice,
          currentPrice: saved?.currentPrice ?? basePrice,
          minPrice: saved?.minPrice ?? null,
          stock: Number(variant.stock),
          priceAdditions: variant.priceAdditions.map((addition, index) => ({ ...(addition.id ? { id: addition.id } : {}), name: addition.name.trim(), type: addition.type, value: Number(addition.value) || 0, ...(addition.description.trim() ? { description: addition.description.trim() } : {}), sortOrder: index })),
          specs: variant.specs,
          photos: variant.photos,
        };
      }),
      photos,
      specifications,
    };

    if (initial) {
      updateType.mutate(
        {
          ...payload,
          variantId: initial.id,
        },
        { onSuccess: onClose },
      );
      return;
    }
    createType.mutate(payload, { onSuccess: onClose });
  };

  return (
    <form onSubmit={submit} className={TYPE_FORM_CLASS}>
      <VariantEditor
        variants={variants}
        onChange={setVariants}
        createdUnits={(variant) => (variant.id ? (savedVariant(variant)?.unitCount ?? 0) : 0)}
        specifications={specifications}
      >
        <div className="space-y-3">
        <div className="space-y-1.5 text-xs font-medium text-[#344054]">
          <span>Product</span>
          {initial ? (
            <Input value={initial.projectName} disabled className="h-9" />
          ) : (
            <SearchableSelect
              value={projectId || undefined}
              onChange={(value) => value && setProjectId(value)}
              clearable={false}
              placeholder="Pilih product"
              searchPlaceholder="Cari product..."
              options={projects.map((project) => ({
                value: project.id,
                label: project.name,
              }))}
              triggerClassName="h-9 bg-white text-sm font-normal"
            />
          )}
        </div>
        <label className="block space-y-1.5 text-xs font-medium text-[#344054]">
          Nama tipe
          <Input
            required
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Contoh: Type 36"
            className="h-9"
          />
        </label>
        <PhotoPicker label="Foto tipe" photos={photos} onChange={setPhotos} />
        </div>
      </VariantEditor>
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={pending}
        >
          Batal
        </Button>
        <Button
          type="submit"
          disabled={pending || !projectId}
        >
          {pending
            ? "Menyimpan..."
            : initial
              ? "Simpan Perubahan"
              : "Tambah Tipe"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function TypeDialog({
  open,
  projects,
  initial,
  onOpenChange,
}: {
  open: boolean;
  projects: ProjectOption[];
  initial: ProjectTypeRow | null;
  onOpenChange: (open: boolean) => void;
}) {
  const attributes = useAttributeDefinitions();
  const specifications: UnitSpecification[] = (attributes.data ?? [])
    .filter((attribute) => attribute.isActive)
    .map(({ code, name, dataType, unit }) => ({ code, name, dataType, unit }));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={TYPE_DIALOG_CLASS}>
        <DialogHeader>
          <DialogTitle>{initial ? "Edit Tipe" : "Tambah Tipe"}</DialogTitle>
          <DialogDescription>
            Isi detail tipe unit. Data akan disimpan ke product yang dipilih.
          </DialogDescription>
        </DialogHeader>
        {open && attributes.isLoading ? (
          <p className="py-8 text-center text-sm text-[#667085]">Memuat spesifikasi unit...</p>
        ) : open && attributes.isError ? (
          <p className="py-8 text-center text-sm text-[#D64545]">Gagal memuat spesifikasi unit.</p>
        ) : open && (
          <TypeForm
            key={`${initial?.id ?? "new-type"}-${specifications.map((item) => item.code).join("-")}`}
            projects={projects}
            initial={initial}
            onClose={() => onOpenChange(false)}
            specifications={specifications}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
