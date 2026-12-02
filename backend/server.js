const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const cors = require('cors');
const express = require('express');
const helmet = require('helmet');
const { getSupabaseConfig } = require('./config/supabase');
const authRoutes = require('./routes/authRoutes');
const clinicRoutes = require('./routes/clinicRoutes');

const app = express();
const port = Number(process.env.PORT) || 5001;

app.use(helmet());
app.use(cors({
  origin: process.env.CLIENT_ORIGIN || 'http://localhost:4173'
}));
app.use(express.json({ limit: '25kb' }));

app.get('/api/health', (req, res) => {
  const supabase = getSupabaseConfig();
  return res.json({
    status: supabase.configured ? 'ok' : 'configuration_required',
    supabaseConfigured: supabase.configured,
    storageMode: supabase.hasServiceRole ? 'supabase_service_role' : supabase.configured ? 'supabase_user_rls' : 'unconfigured',
    authProvider: 'supabase_email'
  });
});

app.use('/api/auth', authRoutes);
app.use('/api', clinicRoutes);

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.code === 'SUPABASE_NOT_CONFIGURED') {
    return res.status(503).json({
      code: error.code,
      message: error.message
    });
  }
  console.error('API request failed:', error.message);
  return res.status(error.status || 500).json({
    message: error.message || 'The request could not be completed. Please try again.'
  });
});

app.listen(port, () => {
  const supabase = getSupabaseConfig();
  console.log(`Clinova API listening on http://localhost:${port}`);
  if (!supabase.configured) {
    console.warn('Warning: SUPABASE_URL and SUPABASE_ANON_KEY are not set in backend/.env. Email auth & cloud storage will stay paused until configured.');
  }
});
