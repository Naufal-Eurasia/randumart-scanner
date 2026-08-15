-- Reset and update the default admin user for Randumart Scan safely.
DO $$
DECLARE
  v_user_id uuid;
BEGIN
  -- 1. Cek apakah user admin@randumart.com sudah ada di auth.users
  SELECT id INTO v_user_id 
  FROM auth.users 
  WHERE email = 'admin@randumart.com';

  -- 2. Jika belum ada, buat user baru
  IF v_user_id IS NULL THEN
    v_user_id := gen_random_uuid();
    
    INSERT INTO auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_user_meta_data,
      created_at,
      updated_at
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_user_id,
      'authenticated',
      'authenticated',
      'admin@randumart.com',
      crypt('AdminRandumart2026!', gen_salt('bf')),
      now(),
      '{"full_name": "Admin Randumart", "role": "admin"}'::jsonb,
      now(),
      now()
    );
  ELSE
    -- 3. Jika sudah ada, update password dan metadatanya (reset)
    UPDATE auth.users
    SET 
      encrypted_password = crypt('AdminRandumart2026!', gen_salt('bf')),
      email_confirmed_at = COALESCE(email_confirmed_at, now()),
      raw_user_meta_data = '{"full_name": "Admin Randumart", "role": "admin"}'::jsonb,
      updated_at = now()
    WHERE id = v_user_id;
  END IF;

  -- 4. Pastikan profil di tabel profiles tersinkronisasi
  INSERT INTO profiles (id, email, full_name, role)
  VALUES (v_user_id, 'admin@randumart.com', 'Admin Randumart', 'admin')
  ON CONFLICT (id) DO UPDATE 
  SET role = 'admin', full_name = 'Admin Randumart';

END $$;