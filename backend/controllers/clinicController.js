const {
  createAuthClient,
  createAdminOrUserClient,
  getSupabaseConfig
} = require('../config/supabase');

const ALLOWED_STATUSES = new Set([
  'Pending',
  'Confirmed',
  'In Queue',
  'Consulting',
  'Completed',
  'Cancelled'
]);

const ALLOWED_AVAILABILITY = new Set([
  'Available',
  'In consultation',
  'On break',
  'Off duty'
]);

function mapAppointment(row) {
  return {
    id: row.id,
    patientId: row.patient_id,
    patient: row.patient_name,
    email: row.patient_email,
    phone: row.patient_phone,
    doctorId: row.doctor_id,
    doctor: row.doctor_name,
    type: row.visit_type,
    date: row.appointment_date,
    time: row.appointment_time,
    notes: row.notes || '',
    status: row.status,
    createdAt: row.created_at
  };
}

function mapDoctor(row) {
  return {
    id: row.id,
    name: row.name,
    specialty: row.specialty,
    availability: row.availability,
    workingHours: row.working_hours,
    experience: row.experience,
    rating: Number(row.rating || 4.9),
    consultationFee: Number(row.consultation_fee || 500)
  };
}

function todayISO() {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')
  ].join('-');
}

async function listDoctors(req, res, next) {
  try {
    const client = getSupabaseConfig().hasServiceRole
      ? createAdminOrUserClient()
      : createAuthClient();
    const { data, error } = await client
      .from('doctors')
      .select('*')
      .order('name', { ascending: true });

    if (error) return next(error);
    return res.json({ doctors: (data || []).map(mapDoctor) });
  } catch (error) {
    return next(error);
  }
}

async function updateDoctorAvailability(req, res, next) {
  const availability = typeof req.body.availability === 'string' ? req.body.availability.trim() : '';
  if (!ALLOWED_AVAILABILITY.has(availability)) {
    return res.status(400).json({ message: 'Invalid doctor availability status.' });
  }

  try {
    const client = createAdminOrUserClient(req.accessToken);
    const { data, error } = await client
      .from('doctors')
      .update({ availability })
      .eq('id', req.params.id)
      .select('*')
      .single();

    if (error) return res.status(400).json({ message: error.message });
    return res.json({ doctor: mapDoctor(data) });
  } catch (error) {
    return next(error);
  }
}

async function getAvailability(req, res, next) {
  const doctorName = typeof req.query.doctor === 'string' ? req.query.doctor.trim() : '';
  const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';

  if (!doctorName || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ message: 'Provide both doctor and date (YYYY-MM-DD).' });
  }

  try {
    const client = getSupabaseConfig().hasServiceRole
      ? createAdminOrUserClient()
      : createAuthClient();
    const { data, error } = await client
      .from('appointment_slots')
      .select('appointment_time')
      .eq('doctor_name', doctorName)
      .eq('appointment_date', date);

    if (error) return next(error);
    const bookedTimes = [...new Set((data || []).map(row => row.appointment_time))];
    return res.json({ doctor: doctorName, date, bookedTimes });
  } catch (error) {
    return next(error);
  }
}

async function listAppointments(req, res, next) {
  try {
    const config = getSupabaseConfig();
    const client = createAdminOrUserClient(req.accessToken);
    const wantClinicScope = req.query.scope === 'clinic' && config.hasServiceRole;

    let query = client
      .from('appointments')
      .select('*')
      .order('appointment_date', { ascending: true })
      .order('appointment_time', { ascending: true });

    if (!wantClinicScope) {
      query = query.eq('patient_id', req.authUser.id);
    }

    const { data, error } = await query;
    if (error) return next(error);
    return res.json({ appointments: (data || []).map(mapAppointment) });
  } catch (error) {
    return next(error);
  }
}

async function createAppointment(req, res, next) {
  const patientName = typeof req.body.patient === 'string' ? req.body.patient.trim().slice(0, 100) : '';
  const patientPhone = typeof req.body.phone === 'string' ? req.body.phone.trim().slice(0, 25) : '';
  const doctorName = typeof req.body.doctor === 'string' ? req.body.doctor.trim().slice(0, 100) : '';
  const visitType = typeof req.body.type === 'string' ? req.body.type.trim().slice(0, 80) : 'General Checkup';
  const appointmentDate = typeof req.body.date === 'string' ? req.body.date.trim() : '';
  const appointmentTime = typeof req.body.time === 'string' ? req.body.time.trim() : '';
  const notes = typeof req.body.notes === 'string' ? req.body.notes.trim().slice(0, 500) : '';

  if (!patientName || !doctorName || !/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate) || !/^\d{2}:\d{2}$/.test(appointmentTime)) {
    return res.status(400).json({ message: 'Please complete patient name, doctor, date, and time slot.' });
  }

  if (appointmentDate < todayISO()) {
    return res.status(400).json({ message: 'Appointments cannot be scheduled in the past.' });
  }

  try {
    const client = createAdminOrUserClient(req.accessToken);

    const { data: conflicts, error: conflictErr } = await client
      .from('appointment_slots')
      .select('appointment_id')
      .eq('doctor_name', doctorName)
      .eq('appointment_date', appointmentDate)
      .eq('appointment_time', appointmentTime)
      .limit(1);

    if (conflictErr) return next(conflictErr);
    if (conflicts && conflicts.length > 0) {
      return res.status(409).json({
        message: `${doctorName} is already booked at ${appointmentTime} on ${appointmentDate}. Please pick another time slot.`
      });
    }

    const { data: doctorRow } = await client
      .from('doctors')
      .select('id')
      .eq('name', doctorName)
      .maybeSingle();

    const { data, error } = await client
      .from('appointments')
      .insert({
        patient_id: req.authUser.id,
        patient_name: patientName,
        patient_email: req.authUser.email || '',
        patient_phone: patientPhone,
        doctor_id: doctorRow ? doctorRow.id : null,
        doctor_name: doctorName,
        visit_type: visitType,
        appointment_date: appointmentDate,
        appointment_time: appointmentTime,
        notes,
        status: 'Confirmed'
      })
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') {
        return res.status(409).json({
          message: `${doctorName} is already booked at ${appointmentTime} on ${appointmentDate}. Please pick another time slot.`
        });
      }
      return res.status(400).json({ message: error.message });
    }
    return res.status(201).json({ appointment: mapAppointment(data) });
  } catch (error) {
    return next(error);
  }
}

async function updateAppointment(req, res, next) {
  const updates = { updated_at: new Date().toISOString() };

  if (typeof req.body.status === 'string') {
    const status = req.body.status.trim();
    if (!ALLOWED_STATUSES.has(status)) {
      return res.status(400).json({ message: 'Invalid appointment status.' });
    }
    updates.status = status;
  }

  if (typeof req.body.date === 'string') {
    const date = req.body.date.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < todayISO()) {
      return res.status(400).json({ message: 'Choose a valid upcoming appointment date.' });
    }
    updates.appointment_date = date;
  }

  if (typeof req.body.time === 'string') {
    const time = req.body.time.trim();
    if (!/^\d{2}:\d{2}$/.test(time)) {
      return res.status(400).json({ message: 'Choose a valid appointment time slot.' });
    }
    updates.appointment_time = time;
  }

  if (typeof req.body.notes === 'string') {
    updates.notes = req.body.notes.trim().slice(0, 500);
  }

  try {
    const config = getSupabaseConfig();
    const client = createAdminOrUserClient(req.accessToken);
    let query = client
      .from('appointments')
      .update(updates)
      .eq('id', req.params.id);

    if (!config.hasServiceRole) {
      query = query.eq('patient_id', req.authUser.id);
    }

    const { data, error } = await query.select('*').single();
    if (error) return res.status(400).json({ message: error.message });
    return res.json({ appointment: mapAppointment(data) });
  } catch (error) {
    return next(error);
  }
}

async function listRecords(req, res, next) {
  try {
    const config = getSupabaseConfig();
    const client = createAdminOrUserClient(req.accessToken);
    let query = client
      .from('medical_records')
      .select('*')
      .order('visit_date', { ascending: false });

    if (!(req.query.scope === 'clinic' && config.hasServiceRole)) {
      query = query.eq('patient_id', req.authUser.id);
    }

    const { data, error } = await query;
    if (error) return next(error);
    return res.json({ records: data || [] });
  } catch (error) {
    return next(error);
  }
}

async function createRecord(req, res, next) {
  const patientName = typeof req.body.patientName === 'string' ? req.body.patientName.trim().slice(0, 100) : '';
  const doctorName = typeof req.body.doctorName === 'string' ? req.body.doctorName.trim().slice(0, 100) : '';
  const department = typeof req.body.department === 'string' ? req.body.department.trim().slice(0, 80) : 'General Checkup';
  const summary = typeof req.body.summary === 'string' ? req.body.summary.trim().slice(0, 1000) : '';
  const prescription = typeof req.body.prescription === 'string' ? req.body.prescription.trim().slice(0, 1000) : '';
  const visitDate = typeof req.body.visitDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.visitDate)
    ? req.body.visitDate
    : todayISO();

  if (!patientName || !doctorName) {
    return res.status(400).json({ message: 'Patient name and doctor name are required.' });
  }

  try {
    const client = createAdminOrUserClient(req.accessToken);
    const recordCode = `MR-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;
    const { data, error } = await client
      .from('medical_records')
      .insert({
        patient_id: req.authUser.id,
        record_code: recordCode,
        patient_name: patientName,
        patient_email: req.authUser.email || '',
        doctor_name: doctorName,
        department,
        visit_date: visitDate,
        summary,
        prescription
      })
      .select('*')
      .single();

    if (error) return res.status(400).json({ message: error.message });
    return res.status(201).json({ record: data });
  } catch (error) {
    return next(error);
  }
}

async function getSettings(req, res, next) {
  try {
    const client = getSupabaseConfig().hasServiceRole
      ? createAdminOrUserClient()
      : createAuthClient();
    const { data, error } = await client
      .from('clinic_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (error) return next(error);
    return res.json({
      settings: data ? {
        clinic: data.clinic_name,
        admin: data.admin_name,
        email: data.contact_email,
        phone: data.contact_phone
      } : null
    });
  } catch (error) {
    return next(error);
  }
}

async function updateSettings(req, res, next) {
  const clinic = typeof req.body.clinic === 'string' ? req.body.clinic.trim().slice(0, 120) : '';
  const admin = typeof req.body.admin === 'string' ? req.body.admin.trim().slice(0, 100) : '';
  const email = typeof req.body.email === 'string' ? req.body.email.trim().slice(0, 120) : '';
  const phone = typeof req.body.phone === 'string' ? req.body.phone.trim().slice(0, 30) : '';

  if (!clinic || !admin || !email || !phone) {
    return res.status(400).json({ message: 'All clinic settings fields are required.' });
  }

  try {
    const client = createAdminOrUserClient(req.accessToken);
    const { data, error } = await client
      .from('clinic_settings')
      .upsert({
        id: 1,
        clinic_name: clinic,
        admin_name: admin,
        contact_email: email,
        contact_phone: phone,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' })
      .select('*')
      .single();

    if (error) return res.status(400).json({ message: error.message });
    return res.json({
      settings: {
        clinic: data.clinic_name,
        admin: data.admin_name,
        email: data.contact_email,
        phone: data.contact_phone
      }
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  listDoctors,
  updateDoctorAvailability,
  getAvailability,
  listAppointments,
  createAppointment,
  updateAppointment,
  listRecords,
  createRecord,
  getSettings,
  updateSettings
};
