-- =============================================================================
-- FLOODGUARD — Supabase Authentication, Role Profiles, Shared Tables & RLS
-- =============================================================================
-- Run this migration in your Supabase Dashboard -> SQL Editor.
-- It is idempotent (safe to re-run) and preserves existing auth.users and
-- existing public.profiles rows.
-- =============================================================================

-- 1. STAFF PROFILES TABLE (Source of Truth for Roles — never trust user_metadata)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  role text NOT NULL CHECK (role IN ('emergency_control', 'relief_staff')),
  assigned_centre_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS assigned_centre_id text,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

-- Ensure existing constraint allows only the two authorized staff roles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%emergency_control%'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_role_check
      CHECK (role IN ('emergency_control', 'relief_staff'));
  END IF;
END $$;

-- Assign default Hubballi centre ('sh-1') to any relief_staff profile missing one
UPDATE public.profiles
SET assigned_centre_id = 'sh-1'
WHERE role = 'relief_staff' AND assigned_centre_id IS NULL;

-- 2. HELPER FUNCTIONS (SECURITY DEFINER so RLS checks never recurse or leak profiles)
CREATE OR REPLACE FUNCTION public.current_staff_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.profiles
  WHERE id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_assigned_centre_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT assigned_centre_id
  FROM public.profiles
  WHERE id = auth.uid()
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.current_staff_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_assigned_centre_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_staff_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_assigned_centre_id() TO authenticated;

-- 3. SHARED OPERATIONAL TABLES
CREATE TABLE IF NOT EXISTS public.hazard_reports (
  id text PRIMARY KEY,
  title text NOT NULL,
  type text NOT NULL CHECK (type IN ('flash_flood', 'road_washout', 'bridge_submerged', 'downed_powerline', 'landslide')),
  severity text NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected')),
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  affected_edge_ids text[] NOT NULL DEFAULT '{}',
  snap_distance_meters integer NOT NULL DEFAULT 0,
  description text NOT NULL DEFAULT '',
  reported_by text NOT NULL DEFAULT 'Public Report',
  reported_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  review_notes text,
  photo_data_url text,
  photo_name text,
  is_simulated boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.road_closures (
  edge_id text PRIMARY KEY,
  is_closed boolean NOT NULL DEFAULT true,
  reason text NOT NULL DEFAULT 'Manual road closure by Emergency Control',
  updated_by uuid REFERENCES auth.users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.relief_centres (
  id text PRIMARY KEY,
  name text NOT NULL,
  node_id text NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  address text NOT NULL,
  status text NOT NULL CHECK (status IN ('open', 'full', 'closed')),
  total_beds integer NOT NULL CHECK (total_beds >= 1),
  occupied_beds integer NOT NULL CHECK (occupied_beds >= 0 AND occupied_beds <= total_beds),
  food_supply_units integer NOT NULL DEFAULT 0 CHECK (food_supply_units >= 0),
  food_status text NOT NULL DEFAULT 'adequate' CHECK (food_status IN ('adequate', 'low', 'critical')),
  medical_kits integer NOT NULL DEFAULT 0 CHECK (medical_kits >= 0),
  medical_status text NOT NULL DEFAULT 'adequate' CHECK (medical_status IN ('adequate', 'low', 'critical')),
  contact_phone text NOT NULL DEFAULT '',
  manager_notes text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  is_simulated boolean NOT NULL DEFAULT true
);

-- Private relief-centre staff operational log (NOT accessible to public or emergency_control)
CREATE TABLE IF NOT EXISTS public.relief_centre_private_notes (
  centre_id text PRIMARY KEY REFERENCES public.relief_centres(id) ON DELETE CASCADE,
  internal_shift_notes text NOT NULL DEFAULT '',
  staff_headcount integer NOT NULL DEFAULT 0 CHECK (staff_headcount >= 0),
  updated_by uuid REFERENCES auth.users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. ENABLE ROW LEVEL SECURITY ON EVERY TABLE
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hazard_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.road_closures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.relief_centres ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.relief_centre_private_notes ENABLE ROW LEVEL SECURITY;

-- 5. RLS POLICIES

-- 5a. public.profiles: Users can ONLY read their own profile; nobody can self-assign or modify roles
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

-- Explicitly no INSERT/UPDATE/DELETE policies for anon or authenticated on profiles.

-- 5b. public.hazard_reports:
-- Public & staff can view hazard reports (needed for map hazards & public report tracking)
DROP POLICY IF EXISTS "hazard_reports_select_all" ON public.hazard_reports;
CREATE POLICY "hazard_reports_select_all"
  ON public.hazard_reports
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- Public users (and staff) can only submit NEW reports in 'pending' state (cannot self-verify)
DROP POLICY IF EXISTS "hazard_reports_insert_pending_only" ON public.hazard_reports;
CREATE POLICY "hazard_reports_insert_pending_only"
  ON public.hazard_reports
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    status = 'pending'
    AND reviewed_at IS NULL
  );

-- ONLY emergency_control can confirm/reject/edit hazard reports
DROP POLICY IF EXISTS "hazard_reports_update_emergency_control" ON public.hazard_reports;
CREATE POLICY "hazard_reports_update_emergency_control"
  ON public.hazard_reports
  FOR UPDATE
  TO authenticated
  USING (public.current_staff_role() = 'emergency_control')
  WITH CHECK (public.current_staff_role() = 'emergency_control');

DROP POLICY IF EXISTS "hazard_reports_delete_emergency_control" ON public.hazard_reports;
CREATE POLICY "hazard_reports_delete_emergency_control"
  ON public.hazard_reports
  FOR DELETE
  TO authenticated
  USING (public.current_staff_role() = 'emergency_control');

-- 5c. public.road_closures:
-- Public & staff can read active road closures for safe routing
DROP POLICY IF EXISTS "road_closures_select_all" ON public.road_closures;
CREATE POLICY "road_closures_select_all"
  ON public.road_closures
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- ONLY emergency_control can insert/update/delete road closures
DROP POLICY IF EXISTS "road_closures_write_emergency_control" ON public.road_closures;
CREATE POLICY "road_closures_write_emergency_control"
  ON public.road_closures
  FOR ALL
  TO authenticated
  USING (public.current_staff_role() = 'emergency_control')
  WITH CHECK (public.current_staff_role() = 'emergency_control');

-- 5d. public.relief_centres:
-- Public & staff can view public relief-centre availability
DROP POLICY IF EXISTS "relief_centres_select_all" ON public.relief_centres;
CREATE POLICY "relief_centres_select_all"
  ON public.relief_centres
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- ONLY relief_staff can update ONLY their assigned relief centre
DROP POLICY IF EXISTS "relief_centres_update_assigned_staff" ON public.relief_centres;
CREATE POLICY "relief_centres_update_assigned_staff"
  ON public.relief_centres
  FOR UPDATE
  TO authenticated
  USING (
    public.current_staff_role() = 'relief_staff'
    AND id = public.current_assigned_centre_id()
  )
  WITH CHECK (
    public.current_staff_role() = 'relief_staff'
    AND id = public.current_assigned_centre_id()
  );

-- 5e. public.relief_centre_private_notes:
-- ONLY relief_staff assigned to that centre can read/write private centre notes.
-- Emergency Control and Public are strictly denied.
DROP POLICY IF EXISTS "private_notes_assigned_staff_only" ON public.relief_centre_private_notes;
CREATE POLICY "private_notes_assigned_staff_only"
  ON public.relief_centre_private_notes
  FOR ALL
  TO authenticated
  USING (
    public.current_staff_role() = 'relief_staff'
    AND centre_id = public.current_assigned_centre_id()
  )
  WITH CHECK (
    public.current_staff_role() = 'relief_staff'
    AND centre_id = public.current_assigned_centre_id()
  );

-- 6. SEED INITIAL HUBBALLI SIMULATED RECORDS (IDEMPOTENT)
INSERT INTO public.relief_centres (
  id, name, node_id, lat, lng, address, status, total_beds, occupied_beds,
  food_supply_units, food_status, medical_kits, medical_status, contact_phone, manager_notes, is_simulated
) VALUES
  ('sh-1', 'KLE Tech Relief Centre (SIMULATED)', 'n6', 15.3693, 75.1220, 'KLE Technological University Campus, Vidyanagar, Hubballi (Simulated)', 'open', 140, 92, 420, 'adequate', 65, 'adequate', 'Simulated: +91-836-000-0101', 'Elevated campus hall, drinking water and backup power active.', true),
  ('sh-2', 'Hosur Community Relief Hall (SIMULATED)', 'n11', 15.3538, 75.1294, 'Hosur Cross, PB Road, Hubballi (Simulated)', 'open', 90, 74, 140, 'low', 22, 'low', 'Simulated: +91-836-000-0102', 'Receiving families from Gokul Road; medical resupply requested.', true),
  ('sh-3', 'Deshpande Nagar Relief Hub (SIMULATED)', 'n17', 15.3570, 75.1378, 'Club Road, Deshpande Nagar, Hubballi (Simulated)', 'open', 180, 55, 610, 'adequate', 95, 'adequate', 'Simulated: +91-836-000-0103', 'High capacity available; first-aid triage team on duty.', true),
  ('sh-4', 'CBT Municipal Relief Hall (SIMULATED)', 'n14', 15.3444, 75.1453, 'Near Central Bus Terminal (CBT), Hubballi (Simulated)', 'full', 85, 85, 190, 'adequate', 30, 'adequate', 'Simulated: +91-836-000-0104', 'All beds occupied. Directing arrivals to Deshpande Nagar Hub.', true),
  ('sh-5', 'Old Hubballi Relief Annex (SIMULATED)', 'n10', 15.3395, 75.1285, 'Old Hubballi Nala Crossing, Hubballi (Simulated)', 'closed', 60, 0, 45, 'critical', 8, 'critical', 'Simulated: +91-836-000-0105', 'Temporarily closed due to low-lying drain water seepage.', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.hazard_reports (
  id, title, type, severity, status, lat, lng, affected_edge_ids, snap_distance_meters,
  description, reported_by, reported_at, reviewed_at, review_notes, is_simulated
) VALUES
  ('haz-1', 'Tolankere–Vidyanagar Road Flooded (SIMULATED)', 'bridge_submerged', 'high', 'verified', 15.36100, 75.11625, ARRAY['e10'], 0, 'Overflow from Tolankere Tank covering road deck. Impassable for vehicles.', 'Hubballi Field Patrol (Simulated)', '2026-12-12T09:15:00Z', '2026-12-12T09:20:00Z', 'Confirmed unsafe in simulation; route planner avoids this road.', true),
  ('haz-2', 'Waterlogging on Unkal–Tolankere Feeder Rd (SIMULATED)', 'flash_flood', 'medium', 'verified', 15.36700, 75.11050, ARRAY['e4'], 0, 'Standing storm water slowing traffic; use caution or higher bypass.', 'Public Report — Unkal (Simulated)', '2026-12-12T09:40:00Z', '2026-12-12T09:55:00Z', 'Confirmed moderate waterlogging; higher route risk score applied.', true),
  ('haz-3', 'Downed Powerline near Vidyanagar–Deshpande Rd (SIMULATED)', 'downed_powerline', 'critical', 'pending', 15.36025, 75.13240, ARRAY['e18'], 0, 'Reported fallen electricity cable across lane near Shirur Park. Awaiting review.', 'Public Report — Vidyanagar (Simulated)', '2026-12-12T11:20:00Z', NULL, NULL, true),
  ('haz-4', 'Storm Drain Overflow on Gokul Road Main (SIMULATED)', 'road_washout', 'low', 'pending', 15.35750, 75.10050, ARRAY['e8'], 0, 'Drain water and branches on outer lane near Gokul Road.', 'Public Report — Gokul Rd (Simulated)', '2026-12-12T11:32:00Z', NULL, NULL, true),
  ('haz-5', 'Unconfirmed Road Slide near KLE–Nrupatunga (SIMULATED)', 'landslide', 'high', 'rejected', 15.37290, 75.12550, ARRAY['e12'], 0, 'Checked by road crew; roadway is clear and safe for travel.', 'Unverified Tip (Simulated)', '2026-12-12T08:50:00Z', '2026-12-12T09:10:00Z', 'Marked Not Confirmed after field inspection.', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.relief_centre_private_notes (centre_id, internal_shift_notes, staff_headcount)
VALUES
  ('sh-1', 'Night shift handoff complete. Generator fuel at 85%.', 6)
ON CONFLICT (centre_id) DO NOTHING;
