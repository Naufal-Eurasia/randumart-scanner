-- Add new columns
ALTER TABLE resi_scan ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE resi_scan ADD COLUMN IF NOT EXISTS nama_produk text;
ALTER TABLE resi_scan ADD COLUMN IF NOT EXISTS jumlah_produk integer NOT NULL DEFAULT 1;

-- Index for filtering soft-deleted rows
CREATE INDEX IF NOT EXISTS resi_scan_deleted_at_idx ON resi_scan (deleted_at);

-- Update SELECT policy: non-admins only see non-deleted rows
DROP POLICY IF EXISTS "resi_scan_select_authenticated" ON resi_scan;
CREATE POLICY "resi_scan_select_authenticated"
  ON resi_scan FOR SELECT TO authenticated
  USING (
    deleted_at IS NULL
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

-- Revoke direct UPDATE on deleted_at column from authenticated role
REVOKE UPDATE (deleted_at) ON resi_scan FROM authenticated;

-- SECURITY DEFINER function: soft delete (admin only)
CREATE OR REPLACE FUNCTION soft_delete_resi(scan_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin') THEN
    RAISE EXCEPTION 'Hanya admin yang dapat menghapus data';
  END IF;
  UPDATE resi_scan SET deleted_at = now() WHERE id = scan_id AND deleted_at IS NULL;
END $$;

-- SECURITY DEFINER function: restore (admin only)
CREATE OR REPLACE FUNCTION restore_resi(scan_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin') THEN
    RAISE EXCEPTION 'Hanya admin yang dapat mengembalikan data';
  END IF;
  UPDATE resi_scan SET deleted_at = NULL WHERE id = scan_id;
END $$;

-- Grant execute to authenticated users (function itself checks admin role)
GRANT EXECUTE ON FUNCTION soft_delete_resi(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION restore_resi(uuid) TO authenticated;
