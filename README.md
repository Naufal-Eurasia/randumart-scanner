# Randumart Scan

## Memperbaiki akun admin Supabase

Jika login admin `admin@randumart.com` gagal dengan pesan error `Database error querying schema`, itu biasanya berarti akun auth tersebut rusak atau data backend Supabase tidak konsisten.

### Perbaikan yang ditambahkan
- `supabase/migrations/20260807061000_reset_admin_user.sql`
  - Migration untuk menghapus dan membuat ulang akun admin default.
- `scripts/reset-admin-user.js`
  - Skrip Node yang dapat dijalankan dengan `SUPABASE_SERVICE_ROLE_KEY` untuk mereset akun admin secara langsung.
- `package.json`
  - `supabase:migrate` ditambahkan untuk menjalankan migrasi secara lokal jika Supabase CLI tersedia.

### Cara menjalankan
1. Pastikan Anda punya service role key Supabase.
2. Set environment variable:
   - `SUPABASE_URL=https://yxqsbqsbymmldbaljezl.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY=<service_role_key>`
3. Jalankan:
   ```bash
   node scripts/reset-admin-user.js
   ```

Jika Anda ingin menjalankan migrasi lokal dengan CLI Supabase:

```bash
npx --yes supabase migration run --yes
```

### Akun admin default
- Email: `admin@randumart.com`
- Password: `AdminRandumart2026!`

> Jika Anda tidak memiliki service role key, buka Supabase dashboard project yang sesuai dan jalankan reset admin secara manual dari panel Auth / SQL.
