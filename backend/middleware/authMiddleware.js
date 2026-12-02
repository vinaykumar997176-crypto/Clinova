const { createAuthClient, getSupabaseConfig, supabaseNotConfiguredError } = require('../config/supabase');

async function requireAuth(req, res, next) {
  if (!getSupabaseConfig().configured) {
    const err = supabaseNotConfiguredError();
    return res.status(err.status).json({ message: err.message, code: err.code });
  }

  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ message: 'Please sign in with your email to continue.' });
  }

  try {
    const supabase = createAuthClient();
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data || !data.user) {
      return res.status(401).json({ message: 'Your session has expired. Please sign in again.' });
    }
    req.authUser = data.user;
    req.accessToken = token;
    return next();
  } catch (error) {
    return res.status(401).json({ message: 'Your session could not be verified. Please sign in again.' });
  }
}

module.exports = requireAuth;
