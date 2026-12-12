import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  HazardReport,
  HazardSeverity,
  HazardStatus,
  HazardType,
  ReliefCentrePrivateNote,
  Shelter,
  ShelterStatus,
  SupplyLevel,
} from '../types';

export interface HazardReportRow {
  id: string;
  title: string;
  type: HazardType;
  severity: HazardSeverity;
  status: HazardStatus;
  lat: number;
  lng: number;
  affected_edge_ids: string[];
  snap_distance_meters: number;
  description: string;
  reported_by: string;
  reported_at: string;
  reviewed_at: string | null;
  review_notes: string | null;
  photo_data_url: string | null;
  photo_name: string | null;
  is_simulated: boolean;
}

export interface ReliefCentreRow {
  id: string;
  name: string;
  node_id: string;
  lat: number;
  lng: number;
  address: string;
  status: ShelterStatus;
  total_beds: number;
  occupied_beds: number;
  food_supply_units: number;
  food_status: SupplyLevel;
  medical_kits: number;
  medical_status: SupplyLevel;
  contact_phone: string;
  manager_notes: string;
  updated_at: string;
  is_simulated: boolean;
}

export interface RoadClosureRow {
  edge_id: string;
  is_closed: boolean;
  reason: string;
}

export function mapHazardRowToDomain(row: HazardReportRow): HazardReport {
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    severity: row.severity,
    status: row.status,
    lat: row.lat,
    lng: row.lng,
    affectedEdgeIds: Array.isArray(row.affected_edge_ids)
      ? row.affected_edge_ids
      : [],
    snapDistanceMeters: row.snap_distance_meters ?? 0,
    description: row.description ?? '',
    reportedBy: row.reported_by ?? 'Public Report',
    reportedAt: row.reported_at,
    ...(row.reviewed_at ? { reviewedAt: row.reviewed_at } : {}),
    ...(row.review_notes ? { reviewNotes: row.review_notes } : {}),
    ...(row.photo_data_url ? { photoDataUrl: row.photo_data_url } : {}),
    ...(row.photo_name ? { photoName: row.photo_name } : {}),
    isSimulated: Boolean(row.is_simulated),
  };
}

export function mapReliefCentreRowToDomain(row: ReliefCentreRow): Shelter {
  return {
    id: row.id,
    name: row.name,
    nodeId: row.node_id,
    lat: row.lat,
    lng: row.lng,
    address: row.address,
    status: row.status,
    totalBeds: row.total_beds,
    occupiedBeds: row.occupied_beds,
    foodSupplyUnits: row.food_supply_units,
    foodStatus: row.food_status,
    medicalKits: row.medical_kits,
    medicalStatus: row.medical_status,
    contactPhone: row.contact_phone,
    managerNotes: row.manager_notes ?? '',
    updatedAt: row.updated_at,
    isSimulated: true,
  };
}

export interface SharedSyncResult {
  available: boolean;
  hazards?: HazardReport[];
  shelters?: Shelter[];
  manualBlockedEdgeIds?: string[];
  reason?: string;
}

export async function fetchSharedOperationalData(
  client: SupabaseClient,
): Promise<SharedSyncResult> {
  const [hazRes, closureRes, centreRes] = await Promise.all([
    client
      .from('hazard_reports')
      .select('*')
      .order('reported_at', { ascending: false }),
    client.from('road_closures').select('edge_id, is_closed, reason'),
    client.from('relief_centres').select('*').order('id', { ascending: true }),
  ]);

  const firstErr = hazRes.error || closureRes.error || centreRes.error;
  if (firstErr) {
    return {
      available: false,
      reason:
        firstErr.code === 'PGRST205'
          ? 'Supabase operational tables are not migrated yet; using LocalStorage data.'
          : firstErr.message,
    };
  }

  const hazards = ((hazRes.data ?? []) as HazardReportRow[]).map(
    mapHazardRowToDomain,
  );
  const shelters = ((centreRes.data ?? []) as ReliefCentreRow[]).map(
    mapReliefCentreRowToDomain,
  );
  const manualBlockedEdgeIds = ((closureRes.data ?? []) as RoadClosureRow[])
    .filter((r) => r.is_closed)
    .map((r) => r.edge_id);

  return {
    available: true,
    hazards,
    shelters,
    manualBlockedEdgeIds,
  };
}

export interface DbWriteResult {
  ok: boolean;
  error?: string;
}

export async function insertPublicHazardReport(
  client: SupabaseClient,
  hazard: HazardReport,
): Promise<DbWriteResult> {
  const { error } = await client.from('hazard_reports').insert({
    id: hazard.id,
    title: hazard.title,
    type: hazard.type,
    severity: hazard.severity,
    status: 'pending',
    lat: hazard.lat,
    lng: hazard.lng,
    affected_edge_ids: hazard.affectedEdgeIds,
    snap_distance_meters: hazard.snapDistanceMeters,
    description: hazard.description,
    reported_by: hazard.reportedBy,
    reported_at: hazard.reportedAt,
    reviewed_at: null,
    review_notes: null,
    photo_data_url: hazard.photoDataUrl ?? null,
    photo_name: hazard.photoName ?? null,
    is_simulated: hazard.isSimulated,
  });

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function updateHazardReviewInDb(
  client: SupabaseClient,
  hazardId: string,
  decision: 'verified' | 'rejected',
  reviewNotes: string,
  confirmedSeverity?: HazardSeverity,
): Promise<DbWriteResult> {
  const payload: Record<string, unknown> = {
    status: decision,
    reviewed_at: new Date().toISOString(),
    review_notes: reviewNotes,
  };
  if (confirmedSeverity) {
    payload.severity = confirmedSeverity;
  }

  const { error } = await client
    .from('hazard_reports')
    .update(payload)
    .eq('id', hazardId);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function upsertRoadClosureInDb(
  client: SupabaseClient,
  edgeId: string,
  isClosed: boolean,
  reason: string,
  userId: string | null,
): Promise<DbWriteResult> {
  const { error } = await client.from('road_closures').upsert(
    {
      edge_id: edgeId,
      is_closed: isClosed,
      reason,
      updated_by: userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'edge_id' },
  );

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function updateReliefCentreInDb(
  client: SupabaseClient,
  shelter: Shelter,
): Promise<DbWriteResult> {
  const { error } = await client
    .from('relief_centres')
    .update({
      status: shelter.status,
      total_beds: shelter.totalBeds,
      occupied_beds: shelter.occupiedBeds,
      food_supply_units: shelter.foodSupplyUnits,
      food_status: shelter.foodStatus,
      medical_kits: shelter.medicalKits,
      medical_status: shelter.medicalStatus,
      manager_notes: shelter.managerNotes,
      updated_at: shelter.updatedAt,
    })
    .eq('id', shelter.id);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function fetchPrivateCentreNotes(
  client: SupabaseClient,
  centreId: string,
): Promise<{ note: ReliefCentrePrivateNote | null; error?: string }> {
  const { data, error } = await client
    .from('relief_centre_private_notes')
    .select('centre_id, internal_shift_notes, staff_headcount, updated_at')
    .eq('centre_id', centreId)
    .maybeSingle();

  if (error) {
    return { note: null, error: error.message };
  }
  if (!data) {
    return { note: null };
  }
  return {
    note: {
      centreId: data.centre_id as string,
      internalShiftNotes: (data.internal_shift_notes as string) ?? '',
      staffHeadcount: Number(data.staff_headcount ?? 0),
      updatedAt: (data.updated_at as string) ?? new Date().toISOString(),
    },
  };
}

export async function upsertPrivateCentreNotes(
  client: SupabaseClient,
  centreId: string,
  internalShiftNotes: string,
  staffHeadcount: number,
  userId: string | null,
): Promise<DbWriteResult> {
  const { error } = await client.from('relief_centre_private_notes').upsert(
    {
      centre_id: centreId,
      internal_shift_notes: internalShiftNotes,
      staff_headcount: Math.max(0, staffHeadcount),
      updated_by: userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'centre_id' },
  );

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}
