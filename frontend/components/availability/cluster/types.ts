export type UnitStatus =
  | "available"
  | "processing"
  | "reserved"
  | "sold"
  | "blocked";
export type Block = string;
export type BlockFilter = string;
export type ClusterView = "grid" | "list";

export type ClusterUnit = {
  id: string;
  code: string;
  type: string;
  variant: string;
  price: number;
  basePrice: number;
  cluster: string;
  block: Block;
  buildingArea: string;
  landArea: string;
  location: string;
  locationLevel: string;
  locationPathIds: string[];
  image: string | null;
  status: UnitStatus;
  customer: string | null;
  discount?: boolean;
};
