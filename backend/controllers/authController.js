const {
  createAuthClient,
  createAdminOrUserClient,
  getSupabaseConfig
} = require('../config/supabase');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(value) {
  if (typeof value !== 'string') return '';
  const cleaned = value.trim().toLowerCase();
  return EMAIL_RE.test(cleaned) ? cleaned : '';
}

function normalizePhone(value) {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/[^\d+\s()-]/g, '').slice(0, 20);
}

function formatUser(authUser, profile) {
  const metadata = authUser?.user_metadata || {};
  return {
    id: authUser.id,
    email: authUser.email || profile?.email || '',
    name: (profile?.full_name || metadata.full_name || '').trim() || 'Patient',
    phone: (profile?.phone || metadata.phone || '').trim(),
    role: profile?.role || 'patient',
    emailVerified: Boolean(authUser.email_confirmed_at)
  };
}

async function fetchOrUpsertProfile(authUser, accessToken, extra = {}) {
  const client = createAdminOrUserClient(accessToken);
  const { data: existing, error: readErr } = await client
    .from('profiles')
    .select('id, email, full_name, phone, role')
    .eq('id', authUser.id)
    .maybeSingle();

  if (readErr) {
    // Table may not be initialized yet; gracefully fall back to auth metadata
    return null;
  }

  if (existing) {
    return existing;
  }

  const metadata = authUser.user_metadata || {};
  const payload = {
    id: authUser.id,
    email: authUser.email || '',
    full_name: (extra.fullName || metadata.full_name || '').trim(),
    phone: (extra.phone || metadata.phone || '').trim(),
    role: 'patient'
  };

  const { data: inserted } = await client
    .from('profiles')
    .upsert(payload, { onConflict: 'id' })
    .select('id, email, full_name, phone, role')
    .maybeSingle();

  return inserted || payload;
}

async function register(req, res, next) {
  const email = normalizeEmail(req.body.email);
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim().slice(0, 100) : '';
  const phone = normalizePhone(req.body.phone);

  if (!email) {
    return res.status(400).json({ message: 'Enter a valid email address.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters.' });
  }
  if (!fullName) {
    return res.status(400).json({ message: 'Enter your full name to register.' });
  }

  try {
    const supabase = createAuthClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: process.env.CLIENT_ORIGIN || 'http://localhost:4173',
        data: {
          full_name: fullName,
          phone
        }
      }
    });

    if (error) {
      return res.status(400).json({ message: error.message });
    }

    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return res.status(409).json({
        message: 'An account with this email already exists. Try signing in instead.'
      });
    }

    if (data.session && data.user) {
      const profile = await fetchOrUpsertProfile(data.user, data.session.access_token, { fullName, phone });
      return res.status(201).json({
        needsEmailVerification: false,
        token: data.session.access_token,
        refreshToken: data.session.refresh_token,
        user: formatUser(data.user, profile)
      });
    }

    return res.status(201).json({
      needsEmailVerification: true,
      email,
      message: `Verification email sent to ${email}. Confirm your email link, then sign in.`
    });
  } catch (error) {
    return next(error);
  }
}

async function login(req, res, next) {
  const email = normalizeEmail(req.body.email);
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    return res.status(400).json({ message: 'Enter your email address and password.' });
  }

  try {
    const supabase = createAuthClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      const lower = error.message.toLowerCase();
      if (lower.includes('email not confirmed')) {
        return res.status(403).json({
          code: 'EMAIL_NOT_CONFIRMED',
          message: 'Please verify your email address first. Check your inbox or resend the confirmation email.'
        });
      }
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const profile = await fetchOrUpsertProfile(data.user, data.session.access_token);
    return res.json({
      token: data.session.access_token,
      refreshToken: data.session.refresh_token,
      user: formatUser(data.user, profile)
    });
  } catch (error) {
    return next(error);
  }
}

async function sendEmailOtp(req, res, next) {
  const email = normalizeEmail(req.body.email);
  const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim().slice(0, 100) : '';
  if (!email) {
    return res.status(400).json({ message: 'Enter a valid email address.' });
  }

  try {
    const supabase = createAuthClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: process.env.CLIENT_ORIGIN || 'http://localhost:4173',
        data: fullName ? { full_name: fullName } : undefined
      }
    });

    if (error) {
      return res.status(400).json({ message: error.message });
    }

    return res.json({
      message: `We sent a 6-digit login code and magic link to ${email}.`
    });
  } catch (error) {
    return next(error);
  }
}

async function verifyEmailOtp(req, res, next) {
  const email = normalizeEmail(req.body.email);
  const otp = typeof req.body.otp === 'string' ? req.body.otp.trim() : '';

  if (!email || !/^\d{6}$/.test(otp)) {
    return res.status(400).json({ message: 'Enter your email address and the 6-digit code.' });
  }

  try {
    const supabase = createAuthClient();
    const { data, error } = await supabase.auth.verifyOtp({
      email,
      token: otp,
      type: 'email'
    });

    if (error || !data.session || !data.user) {
      return res.status(400).json({
        message: 'That email code is invalid or expired. Request a new one and try again.'
      });
    }

    const profile = await fetchOrUpsertProfile(data.user, data.session.access_token);
    return res.json({
      token: data.session.access_token,
      refreshToken: data.session.refresh_token,
      user: formatUser(data.user, profile)
    });
  } catch (error) {
    return next(error);
  }
}

async function resendVerification(req, res, next) {
  const email = normalizeEmail(req.body.email);
  if (!email) {
    return res.status(400).json({ message: 'Enter the email address you registered with.' });
  }

  try {
    const supabase = createAuthClient();
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: {
        emailRedirectTo: process.env.CLIENT_ORIGIN || 'http://localhost:4173'
      }
    });
    if (error) {
      return res.status(400).json({ message: error.message });
    }
    return res.json({ message: `Verification email resent to ${email}.` });
  } catch (error) {
    return next(error);
  }
}

async function resetPassword(req, res, next) {
  const email = normalizeEmail(req.body.email);
  if (!email) {
    return res.status(400).json({ message: 'Enter a valid email address.' });
  }

  try {
    const supabase = createAuthClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: process.env.CLIENT_ORIGIN || 'http://localhost:4173'
    });
    if (error) {
      return res.status(400).json({ message: error.message });
    }
    return res.json({
      message: `If an account exists for ${email}, a password reset email has been sent.`
    });
  } catch (error) {
    return next(error);
  }
}

async function currentUser(req, res, next) {
  try {
    const profile = await fetchOrUpsertProfile(req.authUser, req.accessToken);
    return res.json({ user: formatUser(req.authUser, profile) });
  } catch (error) {
    return next(error);
  }
}

async function updateProfile(req, res, next) {
  const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim().slice(0, 100) : '';
  const phone = normalizePhone(req.body.phone);
  if (!fullName) {
    return res.status(400).json({ message: 'Full name cannot be empty.' });
  }

  try {
    if (!getSupabaseConfig().configured) {
      return res.status(503).json({ message: 'Supabase is not configured.' });
    }
    const client = createAdminOrUserClient(req.accessToken);
    const { data, error } = await client
      .from('profiles')
      .upsert(
        {
          id: req.authUser.id,
          email: req.authUser.email || '',
          full_name: fullName,
          phone,
          updated_at: new Date().toISOString()
        },
        { onConflict: 'id' }
      )
      .select('id, email, full_name, phone, role')
      .single();

    if (error) {
      return res.status(400).json({ message: error.message });
    }

    return res.json({ user: formatUser(req.authUser, data) });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  register,
  login,
  sendEmailOtp,
  verifyEmailOtp,
  resendVerification,
  resetPassword,
  currentUser,
  updateProfile
};
