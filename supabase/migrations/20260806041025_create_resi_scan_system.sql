-- ---------- profiles ----------
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  full_name text,
  role text NOT NULL DEFAULT 'scan',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_select_all_authenticated" ON profiles;
CREATE POLICY "profiles_select_all_authenticated"
  ON profiles FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "profiles_update_own" ON profiles;
CREATE POLICY "profiles_update_own"
  ON profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- ---------- resi_scan ----------
CREATE TABLE IF NOT EXISTS resi_scan (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nomor_resi text NOT NULL,
  status text NOT NULL DEFAULT 'siap_dikirim',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  device text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT resi_scan_nomor_resi_uniq UNIQUE (nomor_resi)
);

ALTER TABLE resi_scan ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "resi_scan_select_authenticated" ON resi_scan;
CREATE POLICY "resi_scan_select_authenticated"
  ON resi_scan FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "resi_scan_insert_authenticated" ON resi_scan;
CREATE POLICY "resi_scan_insert_authenticated"
  ON resi_scan FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = created_by);

DROP POLICY IF EXISTS "resi_scan_update_authenticated" ON resi_scan;
CREATE POLICY "resi_scan_update_authenticated"
  ON resi_scan FOR UPDATE TO authenticated
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "resi_scan_delete_admin" ON resi_scan;
CREATE POLICY "resi_scan_delete_admin"
  ON resi_scan FOR DELETE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

-- ---------- duplicate_scan ----------
CREATE TABLE IF NOT EXISTS duplicate_scan (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nomor_resi text NOT NULL,
  scanned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  device text,
  created_at timestamptz NOT NULL DEFAULT now(),
  original_scan_id uuid REFERENCES resi_scan(id) ON DELETE SET NULL
);

ALTER TABLE duplicate_scan ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "duplicate_scan_select_authenticated" ON duplicate_scan;
CREATE POLICY "duplicate_scan_select_authenticated"
  ON duplicate_scan FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "duplicate_scan_insert_authenticated" ON duplicate_scan;
CREATE POLICY "duplicate_scan_insert_authenticated"
  ON duplicate_scan FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = scanned_by);

DROP POLICY IF EXISTS "duplicate_scan_update_admin" ON duplicate_scan;
CREATE POLICY "duplicate_scan_update_admin"
  ON duplicate_scan FOR UPDATE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  ) WITH CHECK (true);

DROP POLICY IF EXISTS "duplicate_scan_delete_admin" ON duplicate_scan;
CREATE POLICY "duplicate_scan_delete_admin"
  ON duplicate_scan FOR DELETE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

-- ---------- indexes ----------
CREATE INDEX IF NOT EXISTS resi_scan_created_at_idx ON resi_scan (created_at DESC);
CREATE INDEX IF NOT EXISTS resi_scan_created_by_idx ON resi_scan (created_by);
CREATE INDEX IF NOT EXISTS duplicate_scan_created_at_idx ON duplicate_scan (created_at DESC);
CREATE INDEX IF NOT EXISTS duplicate_scan_nomor_resi_idx ON duplicate_scan (nomor_resi);

-- ---------- realtime publication (idempotent via DO block) ----------
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT table_name FROM unnest(ARRAY['resi_scan','duplicate_scan']) AS table_name
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND tablename = r.table_name
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I', r.table_name);
    END IF;
  END LOOP;
END $$;

-- ---------- updated_at trigger ----------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS resi_scan_set_updated_at ON resi_scan;
CREATE TRIGGER resi_scan_set_updated_at
  BEFORE UPDATE ON resi_scan
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------- auto-create profile on signup ----------
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    COALESCE(NEW.raw_user_meta_data->>'role', 'scan')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();
