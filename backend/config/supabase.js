const { createClient } = require('@supabase/supabase-js');

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || '').trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return {
    url,
    anonKey,
    serviceRoleKey,
    configured: Boolean(url && anonKey),
    hasServiceRole: Boolean(url && serviceRoleKey)
  };
}

function supabaseNotConfiguredError() {
  const error = new Error(
    'Supabase is not configured. Add SUPABASE_URL and SUPABASE_ANON_KEY in backend/.env.'
  );
  error.code = 'SUPABASE_NOT_CONFIGURED';
  error.status = 503;
  return error;
}

function createAuthClient() {
  const { url, anonKey, configured } = getSupabaseConfig();
  if (!configured) throw supabaseNotConfiguredError();
  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  });
}

function createUserClient(accessToken) {
  const { url, anonKey, configured } = getSupabaseConfig();
  if (!configured) throw supabaseNotConfiguredError();
  return createClient(url, anonKey, {
    global: {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  });
}

function createAdminOrUserClient(accessToken) {
  const { url, serviceRoleKey, hasServiceRole } = getSupabaseConfig();
  if (hasServiceRole) {
    return createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      }
    });
  }
  return createUserClient(accessToken);
}

module.exports = {
  getSupabaseConfig,
  supabaseNotConfiguredError,
  createAuthClient,
  createUserClient,
  createAdminOrUserClient
};
