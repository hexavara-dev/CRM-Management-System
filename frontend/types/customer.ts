import type { DealActivity, LeadActivity } from "@/types/activity";
import type { Lead } from "@/types/lead";
import { Organization } from "@/types/organization";

export interface Customer {
  id: string;
  tenantId: string;
  organizationId?: string;
  firstName: string;
  lastName?: string;
  phoneNumber?: string;
  email?: string;
  gender?: string;
  age?: number;
  salutation?: string;
  attachedDocument?: string;
  location?: string;
  createdAt?: string;
  created_at?: string;
  organization?: Organization;
  // Deal adalah row Lead yang sama (isDeal), jadi field Deal ikut terkirim.
  leads?: Array<
    Lead & {
      deals?: import("@/types/deal").Deal[];
      isDeal?: boolean;
      refCode?: string | null;
      amount?: number | string | null;
      expectedAmount?: number | string | null;
      dealCreatedAt?: string | null;
    }
  >;
  leadActivities?: LeadActivity[];
  dealActivities?: DealActivity[];
}
