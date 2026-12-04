import type { ProjectPresentation } from "@/lib/presentation";

export type ClusterAvailability = {
  id: string;
  code: string;
  parentId: string | null;
  name: string;
  level: string;
  units: number;
  children: number;
  blocks: number;
  available: number;
  processing: number;
  reserved: number;
  sold: number;
  blocked: number;
};

export type ProjectAvailabilityDetail = {
  id: string;
  code: string;
  name: string;
  location: string;
  companyName: string;
  image: string | null;
  images: string[];
  siteplanImage: string | null;
  description: string | null;
  /** Berkas presentasi project; null bila belum diunggah. */
  presentation: ProjectPresentation | null;
  facilities: { id: string; name: string; iconKey: string | null }[];
  totalUnits: number;
  available: number;
  processing: number;
  reserved: number;
  sold: number;
  blocked: number;
};

export type AvailabilityMetricVariant = "available" | "reserved" | "sold";
