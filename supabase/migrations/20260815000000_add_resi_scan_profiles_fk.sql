DO $$ 
DECLARE
    v_column_name text;
BEGIN
    -- 1. Cari nama kolom yang tersedia di tabel resi_scan
    SELECT column_name INTO v_column_name
    FROM information_schema.columns
    WHERE table_name = 'resi_scan' 
      AND column_name IN ('scanned_by', 'user_id', 'created_by')
    LIMIT 1;

    -- 2. Pasang Foreign Key jika relasi belum ada dan kolom ditemukan
    IF v_column_name IS NOT NULL AND NOT EXISTS (
        SELECT 1 
        FROM information_schema.table_constraints 
        WHERE constraint_name = 'fk_resi_scan_profiles'
    ) THEN
        EXECUTE format('
            ALTER TABLE resi_scan
            ADD CONSTRAINT fk_resi_scan_profiles
            FOREIGN KEY (%I) REFERENCES profiles(id)
            ON DELETE SET NULL;
        ', v_column_name);
    END IF;
END $$;