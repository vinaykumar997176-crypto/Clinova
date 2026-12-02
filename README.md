# MediVoice AI — CLINOVA Application

MediVoice AI is a healthcare clinic & patient portal application built with a static HTML/CSS/JavaScript frontend (`frontend/`) and a Node.js/Express API (`backend/`) powered by **Supabase** for **email-based authentication** and **Postgres cloud storage**.

## Project structure

- `frontend/` — Redesigned landing page, email auth flows (Sign In, Register, 6-digit Email OTP), patient portal, slot-based booking modal, AI receptionist console, and clinic staff dashboard.
- `backend/` — Express API integrating `@supabase/supabase-js` for auth and Postgres storage (`server.js`, `config/supabase.js`, `controllers/`, `middleware/`, `routes/`, `supabase/schema.sql`).
- `scripts/start.js` — Launches both backend (`:5001`) and frontend (`:4173`) from a single command.

## Setup with Supabase

1. Create a Supabase project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** in your Supabase Dashboard and run [backend/supabase/schema.sql](backend/supabase/schema.sql) to create the `profiles`, `doctors`, `appointments`, `medical_records`, and `clinic_settings` tables, RLS policies, and auth trigger.
3. In `backend/.env`, set:
   - `SUPABASE_URL` — Your Supabase Project URL
   - `SUPABASE_ANON_KEY` — Your Supabase `anon` public key
   - `SUPABASE_SERVICE_ROLE_KEY` — Optional service role key for clinic-wide staff operations
4. In the project root, run:
   ```sh
   npm start
   ```
5. Open **http://localhost:4173**.

You can also run each service individually:
- Backend API: `npm run start:backend` (check `http://localhost:5001/api/health`)
- Frontend UI: `npm run start:frontend`

## Key Features

- **Email Authentication (Supabase Auth)**: Register with full name + email + password (with email confirmation & resend support), sign in with password + reset flow, or use passwordless 6-digit email OTP.
- **Conflict-Free Appointment Booking**: Visual time-slot picker checks `/api/appointments/availability` to block taken slots for the chosen doctor and date, with reschedule and cancel support in the Patient Portal.
- **Interactive Staff Operations**: Live queue monitor, appointment status controls, real-time doctor availability toggles, medical record creation/viewer, dynamic 7/30-day charts, CSV export, and notifications.
- **Browser Demo Fallback**: If Supabase keys are not yet configured in `backend/.env`, the frontend continues to let you preview booking, the AI receptionist, and the staff dashboard locally.
