-- MediVoice AI (CLINOVA) Supabase Schema
-- Follows Supabase RLS, indexing, and private trigger schema best practices

create extension if not exists pgcrypto;
create schema if not exists private;

-- 1. Patient / Staff profiles linked to Supabase Auth users
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null default '',
  phone text not null default '',
  role text not null default 'patient' check (role in ('patient', 'staff', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Clinic doctors directory
create table if not exists public.doctors (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  specialty text not null,
  availability text not null default 'Available',
  working_hours text not null default '09:00 AM - 05:00 PM',
  experience text not null default '8+ yrs',
  rating numeric(2,1) not null default 4.9,
  consultation_fee integer not null default 500,
  created_at timestamptz not null default now()
);

-- 3. Appointments (PII protected by RLS)
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid references auth.users(id) on delete set null,
  patient_name text not null,
  patient_email text not null default '',
  patient_phone text not null default '',
  doctor_id uuid references public.doctors(id) on delete set null,
  doctor_name text not null,
  visit_type text not null default 'General Checkup',
  appointment_date date not null,
  appointment_time text not null,
  notes text not null default '',
  status text not null default 'Confirmed' check (status in ('Pending', 'Confirmed', 'In Queue', 'Consulting', 'Completed', 'Cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists appointments_patient_id_idx on public.appointments(patient_id);
create index if not exists appointments_doctor_id_idx on public.appointments(doctor_id);
create unique index if not exists appointments_unique_active_slot_idx
  on public.appointments(doctor_name, appointment_date, appointment_time)
  where status <> 'Cancelled';

-- 4. Non-PII public slot lock table (kept in sync by trigger)
create table if not exists public.appointment_slots (
  appointment_id uuid primary key references public.appointments(id) on delete cascade,
  doctor_name text not null,
  appointment_date date not null,
  appointment_time text not null
);

create index if not exists appointment_slots_lookup_idx
  on public.appointment_slots(doctor_name, appointment_date);

-- 5. Medical records / visit summaries
create table if not exists public.medical_records (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid references auth.users(id) on delete set null,
  record_code text unique not null,
  patient_name text not null,
  patient_email text not null default '',
  doctor_name text not null,
  department text not null,
  visit_date date not null default current_date,
  summary text not null default '',
  prescription text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists medical_records_patient_id_idx on public.medical_records(patient_id);

-- 6. Clinic settings (single-row configuration)
create table if not exists public.clinic_settings (
  id integer primary key default 1 check (id = 1),
  clinic_name text not null default 'Clinova Healthcare',
  admin_name text not null default 'Vinay Kumar',
  contact_email text not null default 'care@medivoice.ai',
  contact_phone text not null default '+91 98765 43210',
  updated_at timestamptz not null default now()
);

-- Private trigger function: auto-create profile on signup
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, phone, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce(new.raw_user_meta_data->>'phone', ''),
    'patient'
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = case when excluded.full_name <> '' then excluded.full_name else public.profiles.full_name end,
        phone = case when excluded.phone <> '' then excluded.phone else public.profiles.phone end,
        updated_at = now();
  return new;
end;
$$;

revoke execute on function private.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure private.handle_new_user();

-- Private trigger function: sync non-PII slot availability
create or replace function private.sync_appointment_slots()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (tg_op = 'DELETE') then
    delete from public.appointment_slots where appointment_id = old.id;
    return old;
  end if;

  if (new.status = 'Cancelled') then
    delete from public.appointment_slots where appointment_id = new.id;
  else
    insert into public.appointment_slots (appointment_id, doctor_name, appointment_date, appointment_time)
    values (new.id, new.doctor_name, new.appointment_date, new.appointment_time)
    on conflict (appointment_id) do update
      set doctor_name = excluded.doctor_name,
          appointment_date = excluded.appointment_date,
          appointment_time = excluded.appointment_time;
  end if;
  return new;
end;
$$;

revoke execute on function private.sync_appointment_slots() from public, anon, authenticated;

drop trigger if exists on_appointment_slot_sync on public.appointments;
create trigger on_appointment_slot_sync
  after insert or update or delete on public.appointments
  for each row execute procedure private.sync_appointment_slots();

-- Seed default doctors & clinic settings
insert into public.doctors (name, specialty, availability, working_hours, experience, rating, consultation_fee)
values
  ('Dr. Aditi Sharma', 'General Physician', 'Available', '09:00 AM - 05:00 PM', '11 yrs', 4.9, 500),
  ('Dr. Rahul Mehta', 'Dental Surgeon', 'Available', '10:00 AM - 06:00 PM', '9 yrs', 4.8, 650),
  ('Dr. Neha Verma', 'Cardiologist', 'In consultation', '11:00 AM - 07:00 PM', '14 yrs', 5.0, 900)
on conflict (name) do nothing;

insert into public.clinic_settings (id, clinic_name, admin_name, contact_email, contact_phone)
values (1, 'Clinova Healthcare', 'Vinay Kumar', 'care@medivoice.ai', '+91 98765 43210')
on conflict (id) do nothing;

-- Enable Row Level Security on all public tables
alter table public.profiles enable row level security;
alter table public.doctors enable row level security;
alter table public.appointments enable row level security;
alter table public.appointment_slots enable row level security;
alter table public.medical_records enable row level security;
alter table public.clinic_settings enable row level security;

-- Grants for Data API roles
grant select, insert, update on public.profiles to authenticated;
grant select on public.doctors to anon, authenticated;
grant select, insert, update on public.appointments to authenticated;
grant select on public.appointment_slots to anon, authenticated;
grant select, insert on public.medical_records to authenticated;
grant select on public.clinic_settings to anon, authenticated;

-- RLS Policies (using TO + (select auth.uid()) + WITH CHECK)
drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id and role = 'patient');

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id and role = 'patient');

drop policy if exists "Doctors are publicly readable" on public.doctors;
create policy "Doctors are publicly readable" on public.doctors
  for select to anon, authenticated
  using (true);

drop policy if exists "Public slot availability is readable" on public.appointment_slots;
create policy "Public slot availability is readable" on public.appointment_slots
  for select to anon, authenticated
  using (true);

drop policy if exists "Users read own appointments" on public.appointments;
create policy "Users read own appointments" on public.appointments
  for select to authenticated
  using ((select auth.uid()) = patient_id);

drop policy if exists "Users create own appointments" on public.appointments;
create policy "Users create own appointments" on public.appointments
  for insert to authenticated
  with check ((select auth.uid()) = patient_id);

drop policy if exists "Users update own appointments" on public.appointments;
create policy "Users update own appointments" on public.appointments
  for update to authenticated
  using ((select auth.uid()) = patient_id)
  with check ((select auth.uid()) = patient_id);

drop policy if exists "Users read own medical records" on public.medical_records;
create policy "Users read own medical records" on public.medical_records
  for select to authenticated
  using ((select auth.uid()) = patient_id);

drop policy if exists "Users create own medical records" on public.medical_records;
create policy "Users create own medical records" on public.medical_records
  for insert to authenticated
  with check ((select auth.uid()) = patient_id);

drop policy if exists "Clinic settings are publicly readable" on public.clinic_settings;
create policy "Clinic settings are publicly readable" on public.clinic_settings
  for select to anon, authenticated
  using (true);
