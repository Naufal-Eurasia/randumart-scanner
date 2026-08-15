#!/usr/bin/env node
const { createClient } = require('@supabase/supabase-js');

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceRoleKey) {
  console.error('Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in the environment.');
  process.exit(1);
}

const supabase = createClient(url, serviceRoleKey);
const adminEmail = 'admin@randumart.com';
const adminPassword = 'AdminRandumart2026!';

async function findAdminUser() {
  const { data, error } = await supabase.auth.admin.listUsers({ query: adminEmail });
  if (error) throw error;
  return (data?.users ?? []).find((user) => user.email === adminEmail);
}

async function deleteUser(userId) {
  const { error } = await supabase.auth.admin.deleteUser(userId);
  if (error) throw error;
}

async function createAdminUser() {
  const { data, error } = await supabase.auth.admin.createUser({
    email: adminEmail,
    password: adminPassword,
    email_confirm: true,
    user_metadata: {
      full_name: 'Admin Randumart',
      role: 'admin',
    },
  });

  if (error) throw error;
  return data.user;
}

(async () => {
  try {
    console.log('Looking for existing admin user:', adminEmail);
    const existing = await findAdminUser();

    if (existing) {
      console.log('Existing admin user found, deleting:', existing.id);
      await deleteUser(existing.id);
    }

    console.log('Creating new admin user...');
    const user = await createAdminUser();
    console.log('Admin user created successfully:');
    console.log(`  Email: ${adminEmail}`);
    console.log(`  Password: ${adminPassword}`);
    console.log('Use this account to log in once the Supabase backend is fixed.');
  } catch (err) {
    console.error('Failed to reset admin user:', err.message ?? err);
    process.exit(1);
  }
})();
