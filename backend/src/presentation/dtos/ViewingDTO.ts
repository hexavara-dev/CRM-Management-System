export interface CreateViewingDTO {
  tenantId: string;
  /** Internal context from Detail Lead; this is not persisted on Viewing. */
  leadId?: string;
  slotId?: string;
  customerId: string;
  locationId?: string;
  sourceId?: string;
  unitId?: string;
  statusId?: string;
  name?: string;
  email?: string;
  /** Date-time for regular viewing schedules. */
  scheduledAt?: Date;
  /** Date-only input used by survey scheduling from a Lead. */
  scheduledDate?: string;
  durationMinutes?: number | null;
  actorId?: string;
  notes?: string;
}

export interface UpdateViewingDTO {
  slotId?: string;
  leadId?: string;
  customerId?: string;
  locationId?: string;
  sourceId?: string;
  unitId?: string;
  statusId?: string;
  name?: string;
  email?: string;
  scheduledAt?: Date;
  durationMinutes?: number | null;
  actorId?: string;
  notes?: string;
}
