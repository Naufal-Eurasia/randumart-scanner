-- Insert User Admin ke Auth Supabase jika belum ada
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
)
SELECT 
  '00000000-0000-0000-0000-000000000000',
  gen_random_uuid(),
  'authenticated',
  'authenticated',
  'admin@randumart.com',
  crypt('AdminRandumart2026!', gen_salt('bf')),
  now(),
  '{"full_name": "Admin Randumart", "role": "admin"}'::jsonb,
  now(),
  now()
WHERE NOT EXISTS (
  SELECT 1 FROM auth.users WHERE email = 'admin@randumart.com'
);

-- Insert/Sync ke tabel profiles
INSERT INTO profiles (id, email, full_name, role)
SELECT 
  id, 
  email, 
  'Admin Randumart', 
  'admin'
FROM auth.users 
WHERE email = 'admin@randumart.com'
ON CONFLICT (id) DO UPDATE 
SET role = 'admin', full_name = 'Admin Randumart';