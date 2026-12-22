-- ============================================================
-- RoadGuard AI - Supabase Database Schema & Security Policies
-- Urban Road Damage & Geospatial Monitoring System
-- ============================================================
-- Run this entire script in your Supabase project:
-- Dashboard -> SQL Editor -> New Query -> Paste & Run
-- ============================================================

-- 1. Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Departments Table
CREATE TABLE IF NOT EXISTS public.departments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  contact_email TEXT,
  sla_hours INTEGER NOT NULL DEFAULT 72,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed default urban road departments
INSERT INTO public.departments (id, name, description, contact_email, sla_hours)
VALUES
  ('roads', 'Roads & Pavements Dept', 'Handles potholes, asphalt cracks, subsidence, and road resurfacing.', 'roads@city.gov', 48),
  ('drainage', 'Drainage & Stormwater Dept', 'Handles waterlogging, clogged drains, and flood-damaged roads.', 'drainage@city.gov', 24),
  ('emergency', 'Emergency Road Response', 'Handles critical cave-ins, sinkholes, and severe accident hazards.', 'emergency@city.gov', 6),
  ('traffic', 'Traffic & Road Signage Dept', 'Handles damaged dividers, speed breakers, bollards, and markings.', 'traffic@city.gov', 72),
  ('bridges', 'Bridges & Culverts Dept', 'Handles flyover expansion joints, bridge decks, and culverts.', 'bridges@city.gov', 24)
ON CONFLICT (id) DO NOTHING;

-- 3. User Profiles Table (linked to Supabase Auth)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT 'Citizen',
  email TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'citizen' CHECK (role IN ('citizen', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Auto-create profile when a new user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'role', 'citizen')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 4. Complaints Table (Core Road Damage Reports)
CREATE TABLE IF NOT EXISTS public.complaints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tracking_code TEXT NOT NULL UNIQUE,
  citizen_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  citizen_name TEXT NOT NULL,
  citizen_email TEXT NOT NULL,

  -- Issue Details
  title TEXT NOT NULL,
  description TEXT,
  damage_type TEXT NOT NULL,
  photo_url TEXT NOT NULL,
  image_hash TEXT,

  -- Geospatial Location (OpenStreetMap / GPS)
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  address TEXT,

  -- AI Priority & Risk Assessment
  priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('High', 'Medium', 'Low')),
  risk_score INTEGER NOT NULL DEFAULT 50 CHECK (risk_score BETWEEN 0 AND 100),
  ai_confidence INTEGER NOT NULL DEFAULT 75 CHECK (ai_confidence BETWEEN 0 AND 100),
  ai_summary TEXT,
  ai_priority_override BOOLEAN NOT NULL DEFAULT FALSE,

  -- Real vs Fake Photo Verification
  authenticity_status TEXT NOT NULL DEFAULT 'Pending'
    CHECK (authenticity_status IN ('Real', 'Suspicious', 'Likely Fake', 'Verified Real', 'Confirmed Fake', 'Pending')),
  authenticity_score INTEGER NOT NULL DEFAULT 70 CHECK (authenticity_score BETWEEN 0 AND 100),
  authenticity_checks JSONB NOT NULL DEFAULT '[]'::jsonb,
  exif_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,

  -- Workflow & Department Assignment
  status TEXT NOT NULL DEFAULT 'Submitted'
    CHECK (status IN ('Submitted', 'AI Verified', 'Assigned', 'In Progress', 'Resolved', 'Rejected')),
  department_id TEXT REFERENCES public.departments(id),
  admin_remarks TEXT,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

-- Indexes for fast geospatial filtering and priority sorting
CREATE INDEX IF NOT EXISTS idx_complaints_risk_score ON public.complaints (risk_score DESC);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON public.complaints (status);
CREATE INDEX IF NOT EXISTS idx_complaints_priority ON public.complaints (priority);
CREATE INDEX IF NOT EXISTS idx_complaints_citizen ON public.complaints (citizen_id);
CREATE INDEX IF NOT EXISTS idx_complaints_image_hash ON public.complaints (image_hash);
CREATE INDEX IF NOT EXISTS idx_complaints_location ON public.complaints (latitude, longitude);

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  IF NEW.status = 'Resolved' AND OLD.status <> 'Resolved' THEN
    NEW.resolved_at = NOW();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_complaints_updated_at ON public.complaints;
CREATE TRIGGER trg_complaints_updated_at
  BEFORE UPDATE ON public.complaints
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Complaint History / Audit Log
CREATE TABLE IF NOT EXISTS public.complaint_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  changed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  old_status TEXT,
  new_status TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Helper function to check Admin role safely (avoids RLS recursion)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- 7. Row Level Security (RLS)
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_history ENABLE ROW LEVEL SECURITY;

-- Departments: anyone authenticated can read
DROP POLICY IF EXISTS "Departments readable by all" ON public.departments;
CREATE POLICY "Departments readable by all"
  ON public.departments FOR SELECT
  TO authenticated, anon
  USING (true);

-- Profiles: users read/update own profile; admins read all
DROP POLICY IF EXISTS "Users view own profile" ON public.profiles;
CREATE POLICY "Users view own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid() AND role = (SELECT role FROM public.profiles WHERE id = auth.uid()));

-- Complaints:
-- Citizens can view their own complaints; Admins can view ALL complaints
DROP POLICY IF EXISTS "View complaints" ON public.complaints;
CREATE POLICY "View complaints"
  ON public.complaints FOR SELECT
  TO authenticated
  USING (citizen_id = auth.uid() OR public.is_admin());

-- Citizens can insert their own complaints
DROP POLICY IF EXISTS "Citizens create complaints" ON public.complaints;
CREATE POLICY "Citizens create complaints"
  ON public.complaints FOR INSERT
  TO authenticated
  WITH CHECK (citizen_id = auth.uid());

-- Admins can update any complaint (assign department, status, verify fake/real)
DROP POLICY IF EXISTS "Admins update complaints" ON public.complaints;
CREATE POLICY "Admins update complaints"
  ON public.complaints FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- History: visible to complaint owner or admin
DROP POLICY IF EXISTS "View complaint history" ON public.complaint_history;
CREATE POLICY "View complaint history"
  ON public.complaint_history FOR SELECT
  TO authenticated
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.complaints c
      WHERE c.id = complaint_id AND c.citizen_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Insert complaint history" ON public.complaint_history;
CREATE POLICY "Insert complaint history"
  ON public.complaint_history FOR INSERT
  TO authenticated
  WITH CHECK (changed_by = auth.uid() OR public.is_admin());

-- 8. Storage Bucket for Road Damage Photos
INSERT INTO storage.buckets (id, name, public)
VALUES ('complaint-photos', 'complaint-photos', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public view complaint photos" ON storage.objects;
CREATE POLICY "Public view complaint photos"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'complaint-photos');

DROP POLICY IF EXISTS "Authenticated upload complaint photos" ON storage.objects;
CREATE POLICY "Authenticated upload complaint photos"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'complaint-photos');

-- ============================================================
-- To promote a registered user to ADMIN, run:
-- UPDATE public.profiles SET role = 'admin' WHERE email = 'admin@example.com';
-- ============================================================
