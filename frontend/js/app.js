const API_BASE = (window.CLINOVA_API_URL || 'http://localhost:5001/api').replace(/\/$/, '');

const TIME_SLOTS = [
  '09:30', '10:00', '10:30', '11:00',
  '11:30', '12:00', '14:00', '14:30',
  '15:00', '16:00', '16:30', '17:00'
];

function getTodayISO() {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')
  ].join('-');
}

const todayISO = getTodayISO();

const defaultDoctors = [
  { id: 'doc-1', name: 'Dr. Aditi Sharma', specialty: 'General Physician', availability: 'Available', workingHours: '09:00 AM - 05:00 PM', experience: '11 yrs', rating: 4.9, consultationFee: 500 },
  { id: 'doc-2', name: 'Dr. Rahul Mehta', specialty: 'Dental Surgeon', availability: 'Available', workingHours: '10:00 AM - 06:00 PM', experience: '9 yrs', rating: 4.8, consultationFee: 650 },
  { id: 'doc-3', name: 'Dr. Neha Verma', specialty: 'Cardiologist', availability: 'In consultation', workingHours: '11:00 AM - 07:00 PM', experience: '14 yrs', rating: 5.0, consultationFee: 900 }
];

const initialAppointments = [
  { id: 'demo-1', patient: 'John Doe', doctor: 'Dr. Aditi Sharma', type: 'General Checkup', date: todayISO, time: '10:30', status: 'Confirmed', phone: '+91 9876543210', notes: 'Annual physical' },
  { id: 'demo-2', patient: 'Priya Sharma', doctor: 'Dr. Rahul Mehta', type: 'Dental Care', date: todayISO, time: '11:00', status: 'Pending', phone: '+91 9876543211', notes: 'Routine cleaning' },
  { id: 'demo-3', patient: 'Rahul Mehta', doctor: 'Dr. Neha Verma', type: 'Cardiology Consult', date: todayISO, time: '11:30', status: 'Consulting', phone: '+91 9876543212', notes: 'ECG review' },
  { id: 'demo-4', patient: 'Sneha Kapoor', doctor: 'Dr. Aditi Sharma', type: 'Follow-up', date: todayISO, time: '12:00', status: 'In Queue', phone: '+91 9876543213', notes: 'Blood test follow-up' }
];

const initialRecords = [
  { id: 'rec-1', record_code: 'MR-2026-0001', patient_name: 'John Doe', doctor_name: 'Dr. Aditi Sharma', department: 'General Checkup', visit_date: todayISO, summary: 'Vitals stable (BP 118/78). Routine blood panel normal.', prescription: 'Vitamin D3 once weekly for 8 weeks.' },
  { id: 'rec-2', record_code: 'MR-2026-0002', patient_name: 'Priya Sharma', doctor_name: 'Dr. Rahul Mehta', department: 'Dental Care', visit_date: todayISO, summary: 'Scaling completed; mild enamel sensitivity on lower molar.', prescription: 'Desensitizing toothpaste twice daily.' },
  { id: 'rec-3', record_code: 'MR-2026-0003', patient_name: 'Rahul Mehta', doctor_name: 'Dr. Neha Verma', department: 'Cardiology', visit_date: todayISO, summary: 'Resting ECG sinus rhythm. Lipid profile within target.', prescription: 'Continue low-sodium diet and 30 min daily walk.' }
];

const defaultSettings = {
  clinic: 'Clinova Healthcare',
  admin: 'Vinay Kumar',
  email: 'care@medivoice.ai',
  phone: '+91 98765 43210'
};

const initialNotifications = [
  { id: 'n1', text: 'New appointment confirmed for John Doe at 10:30 AM.', time: '2 mins ago', read: false },
  { id: 'n2', text: 'Dr. Neha Verma is currently in consultation.', time: '8 mins ago', read: false },
  { id: 'n3', text: 'Patient Sneha Kapoor checked into the live queue.', time: '14 mins ago', read: false },
  { id: 'n4', text: 'Supabase email authentication and slot checks are ready.', time: '25 mins ago', read: false }
];

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function saveStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

let clinicDoctors = readStorage('clinovaDoctors', defaultDoctors);
if (!Array.isArray(clinicDoctors) || !clinicDoctors.length) clinicDoctors = [...defaultDoctors];

let appointments = readStorage('clinovaAppointments', initialAppointments);
if (!Array.isArray(appointments)) appointments = [...initialAppointments];

let medicalRecords = readStorage('clinovaRecords', initialRecords);
if (!Array.isArray(medicalRecords)) medicalRecords = [...initialRecords];

let notifications = readStorage('clinovaNotifications', initialNotifications);
if (!Array.isArray(notifications)) notifications = [...initialNotifications];

let settings = { ...defaultSettings, ...readStorage('clinovaSettings', {}) };
let currentPage = 'Dashboard';
let appointmentFilter = 'All';
let chartRange = '7d';
let activePatient = null;
let supabaseConfigured = false;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[ch]);
}

function showToast(message, type = 'info') {
  const region = document.getElementById('toastRegion');
  if (!region) return;
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${escapeHtml(message)}</span><button type="button" aria-label="Dismiss">×</button>`;
  toast.querySelector('button').addEventListener('click', () => toast.remove());
  region.appendChild(toast);
  window.setTimeout(() => {
    if (toast.isConnected) toast.remove();
  }, 4500);
}

function getAuthToken() {
  return sessionStorage.getItem('clinovaAuthToken') || '';
}

async function requestApi(path, options = {}) {
  const { method = options.body ? 'POST' : 'GET', body = null, token = getAuthToken() } = options;
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(`Cannot reach the MediVoice AI API at ${API_BASE}. Run "npm start" from the project root.`);
    }
    throw error;
  }

  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(result.message || 'Request failed. Please try again.');
    err.code = result.code;
    err.status = response.status;
    throw err;
  }
  return result;
}

function addNotification(text) {
  notifications.unshift({
    id: `n-${Date.now()}`,
    text,
    time: 'Just now',
    read: false
  });
  notifications = notifications.slice(0, 20);
  saveStorage('clinovaNotifications', notifications);
  updateNotificationBadges();
}

function updateNotificationBadges() {
  const unread = notifications.filter(n => !n.read).length;
  const sb = document.getElementById('sidebarNotifBadge');
  const dot = document.getElementById('topbarNotifDot');
  if (sb) {
    sb.textContent = String(unread);
    sb.hidden = unread === 0;
  }
  if (dot) {
    dot.textContent = String(unread);
    dot.hidden = unread === 0;
  }
}

function applySettingsToChrome() {
  const clinicEl = document.getElementById('sidebarClinicName');
  const adminEl = document.getElementById('topbarAdminName');
  const avatarEl = document.getElementById('topbarAvatar');
  if (clinicEl) clinicEl.textContent = settings.clinic;
  if (adminEl) adminEl.textContent = settings.admin;
  if (avatarEl) {
    const initials = settings.admin.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || 'CL';
    avatarEl.textContent = initials;
  }
}

function statusClass(status) {
  if (status === 'Pending' || status === 'Waiting') return 'pending';
  if (status === 'In Queue' || status === 'Consulting') return 'queue';
  if (status === 'Cancelled') return 'cancelled';
  return 'confirmed';
}

function formatDate(date) {
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

function formatTime12h(time24) {
  const [hStr, mStr] = String(time24 || '09:00').split(':');
  const h = Number(hStr);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${period}`;
}

function initialsFromName(name) {
  return String(name || 'DR')
    .replace(/^Dr\.\s*/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0].toUpperCase())
    .join('') || 'DR';
}

function renderLandingDoctors() {
  const grid = document.getElementById('landingDoctorsGrid');
  const heroCount = document.getElementById('heroDoctorCount');
  if (heroCount) heroCount.textContent = String(clinicDoctors.length);
  if (!grid) return;

  grid.innerHTML = clinicDoctors.map(doc => {
    const isAvail = doc.availability === 'Available';
    return `
      <article class="doctor-card">
        <div class="doctor-card-head">
          <div class="doctor-avatar" aria-hidden="true">${escapeHtml(initialsFromName(doc.name))}</div>
          <div>
            <h3>${escapeHtml(doc.name)}</h3>
            <small>${escapeHtml(doc.specialty)}</small>
          </div>
          <span class="status ${isAvail ? 'confirmed' : 'pending'}" style="margin-left:auto">${escapeHtml(doc.availability)}</span>
        </div>
        <div class="doctor-meta-row">
          <span class="doctor-chip">★ ${escapeHtml(doc.rating)}</span>
          <span class="doctor-chip">${escapeHtml(doc.experience)} exp</span>
          <span class="doctor-chip">₹${escapeHtml(doc.consultationFee)} fee</span>
        </div>
        <div class="doctor-card-foot">
          <small>${escapeHtml(doc.workingHours)}</small>
          <button type="button" class="add-btn" data-book-doctor="${escapeHtml(doc.name)}">Book slot →</button>
        </div>
      </article>
    `;
  }).join('');

  grid.querySelectorAll('[data-book-doctor]').forEach(btn => {
    btn.addEventListener('click', () => {
      handleBookEntry({ doctor: btn.dataset.bookDoctor });
    });
  });

  const doctorSelect = document.getElementById('appointmentDoctor');
  if (doctorSelect) {
    const current = doctorSelect.value;
    doctorSelect.innerHTML = clinicDoctors
      .map(d => `<option value="${escapeHtml(d.name)}">${escapeHtml(d.name)} (${escapeHtml(d.specialty)})</option>`)
      .join('');
    if (current) doctorSelect.value = current;
  }
}

function handleBookEntry(opts = {}) {
  const token = getAuthToken();
  if (token || !supabaseConfigured || opts.allowGuest) {
    openModal(opts);
    return;
  }
  window.dispatchEvent(new CustomEvent('clinova:require-auth-for-booking', { detail: opts }));
}

/* Booking Modal & Slot Picker */
async function refreshSlotPicker(preferredTime = '') {
  const grid = document.getElementById('slotPickerGrid');
  const statusEl = document.getElementById('slotAvailabilityStatus');
  const doctorSelect = document.getElementById('appointmentDoctor');
  const dateInput = document.getElementById('appointmentDate');
  const timeInput = document.getElementById('appointmentTime');
  if (!grid || !doctorSelect || !dateInput || !timeInput) return;

  const doctor = doctorSelect.value;
  const date = dateInput.value || todayISO;
  const rescheduleId = document.getElementById('rescheduleAppointmentId').value;

  const localTaken = new Set(
    appointments
      .filter(a => a.doctor === doctor && a.date === date && a.status !== 'Cancelled' && String(a.id) !== String(rescheduleId))
      .map(a => a.time)
  );

  if (supabaseConfigured) {
    statusEl.textContent = 'Checking live slots…';
    try {
      const data = await requestApi(
        `/appointments/availability?doctor=${encodeURIComponent(doctor)}&date=${encodeURIComponent(date)}`,
        { token: '' }
      );
      (data.bookedTimes || []).forEach(t => localTaken.add(t));
    } catch {
      // Fall back quietly to local state
    }
  }

  const openSlots = TIME_SLOTS.filter(t => !localTaken.has(t));
  statusEl.textContent = openSlots.length
    ? `${openSlots.length} open slots on ${formatDate(date)}`
    : 'No slots left on this date';

  let activeTime = preferredTime && !localTaken.has(preferredTime)
    ? preferredTime
    : (openSlots[0] || '');
  timeInput.value = activeTime;

  grid.innerHTML = TIME_SLOTS.map(slot => {
    const taken = localTaken.has(slot);
    const selected = slot === activeTime;
    return `<button type="button" class="slot-chip${selected ? ' is-selected' : ''}" data-slot="${slot}" ${taken ? 'disabled title="Already booked"' : ''}>${formatTime12h(slot)}</button>`;
  }).join('');

  grid.querySelectorAll('.slot-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      grid.querySelectorAll('.slot-chip').forEach(b => b.classList.remove('is-selected'));
      btn.classList.add('is-selected');
      timeInput.value = btn.dataset.slot;
    });
  });
}

function openModal(opts = {}) {
  const modalBg = document.getElementById('modalBg');
  const titleEl = document.getElementById('modalTitle');
  const saveBtn = document.getElementById('saveAppointmentBtn');
  const rescheduleInput = document.getElementById('rescheduleAppointmentId');
  const patientNameInput = document.getElementById('appointmentPatient');
  const patientPhoneInput = document.getElementById('appointmentPhone');
  const doctorSelect = document.getElementById('appointmentDoctor');
  const typeSelect = document.getElementById('appointmentType');
  const dateInput = document.getElementById('appointmentDate');
  const notesInput = document.getElementById('appointmentNotes');

  const resched = opts.rescheduleAppointment || null;
  rescheduleInput.value = resched ? String(resched.id) : '';
  titleEl.textContent = resched ? 'Reschedule Appointment' : 'Book Appointment';
  saveBtn.textContent = resched ? 'Save New Slot' : 'Confirm Appointment';

  dateInput.min = todayISO;
  dateInput.value = (resched?.date || opts.date || todayISO) >= todayISO ? (resched?.date || opts.date || todayISO) : todayISO;

  patientNameInput.value = resched?.patient || (activePatient && activePatient.name !== 'Patient' ? activePatient.name : '');
  patientPhoneInput.value = resched?.phone || (activePatient?.phone || '');
  notesInput.value = resched?.notes || '';

  const targetDoctor = resched?.doctor || opts.doctor;
  if (targetDoctor) {
    doctorSelect.value = targetDoctor;
    if (targetDoctor.includes('Rahul')) typeSelect.value = 'Dental Care';
    else if (targetDoctor.includes('Neha')) typeSelect.value = 'Cardiology Consult';
  }
  if (resched?.type) typeSelect.value = resched.type;

  modalBg.style.display = 'grid';
  refreshSlotPicker(resched?.time || opts.time || '');
  patientNameInput.focus();
}

function closeModal() {
  const modalBg = document.getElementById('modalBg');
  if (modalBg) modalBg.style.display = 'none';
}

/* Info / Records Modal */
function openInfoModal(title, bodyHtml, actionsHtml) {
  const bg = document.getElementById('infoModalBg');
  document.getElementById('infoModalTitle').textContent = title;
  document.getElementById('infoModalBody').innerHTML = bodyHtml;
  document.getElementById('infoModalActions').innerHTML = actionsHtml || '<button type="button" class="add-btn" onclick="closeInfoModal()">Done</button>';
  bg.style.display = 'grid';
}

function closeInfoModal() {
  const bg = document.getElementById('infoModalBg');
  if (bg) bg.style.display = 'none';
}

function openLegalModal(topic) {
  if (topic === 'privacy') {
    openInfoModal('Privacy & Patient Data Notice', `
      <p><strong>Authentication:</strong> Patient accounts authenticate via Supabase Email Auth. Passwords and verification tokens are handled by Supabase rather than stored in plain frontend code.</p>
      <p><strong>Appointment Storage:</strong> When Supabase is configured in <code>backend/.env</code>, bookings, profiles, and visit summaries are persisted in Supabase Postgres with Row Level Security enabled.</p>
      <p><strong>Demo Notice:</strong> Replace this sample policy with your clinic's HIPAA / DPDP compliance notice before production launch.</p>
    `);
  } else if (topic === 'terms') {
    openInfoModal('Clinic Terms & Conditions', `
      <p><strong>Scheduling:</strong> Confirmed slots hold your preferred consultation window. Please arrive 10 minutes before your scheduled appointment time.</p>
      <p><strong>Rescheduling &amp; Cancellations:</strong> Patients can reschedule or cancel upcoming bookings anytime from the Patient Portal.</p>
      <p><strong>Emergency Care:</strong> MediVoice AI is a clinic scheduling assistant and should not be used for life-threatening medical emergencies.</p>
    `);
  } else {
    openInfoModal('Help & Clinic Support', `
      <p><strong>Clinic Desk:</strong> ${escapeHtml(settings.clinic)}</p>
      <p><strong>Email:</strong> ${escapeHtml(settings.email)}<br><strong>Phone:</strong> ${escapeHtml(settings.phone)}</p>
      <p>Need quick help booking or checking queue times? Launch our AI Assistant or go straight to booking.</p>
    `, `
      <button type="button" class="cancel" onclick="closeInfoModal(); toggleChat(true)">Open AI Assistant</button>
      <button type="button" class="add-btn" onclick="closeInfoModal(); handleBookEntry()">Book Appointment</button>
    `);
  }
}

/* Staff Dashboard Rendering */
function setDashboardNavOpen(isOpen) {
  const app = document.getElementById('adminApp');
  const btn = document.getElementById('dashboardMenuToggle');
  if (!app || !btn) return;
  app.classList.toggle('nav-open', isOpen);
  btn.setAttribute('aria-expanded', String(isOpen));
}

function showPage(page) {
  currentPage = page;
  setDashboardNavOpen(false);
  document.querySelectorAll('.nav button').forEach(button => {
    button.classList.toggle('active', button.dataset.page === page);
  });
  render();
}

function titleBlock(title, subtitle, action = '') {
  return `<div class="page-title"><div><h1>${title}</h1><p>${subtitle}</p></div>${action}</div>`;
}

function dashboard() {
  const upcoming = [...appointments]
    .filter(a => a.status !== 'Cancelled' && a.status !== 'Completed')
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
    .slice(0, 5);

  const inQueueCount = appointments.filter(a => a.status === 'In Queue' || a.status === 'Consulting').length;
  const availableDocs = clinicDoctors.filter(d => d.availability === 'Available').length;
  const uniquePatients = new Set(appointments.map(a => a.patient)).size;

  const is30 = chartRange === '30d';
  const bookedPath = is30
    ? 'M40 138 C95 110 135 90 190 98 S280 65 340 72 S430 48 490 62 S575 40 640 52'
    : 'M40 112 C85 130 105 105 140 83 S205 135 240 112 S305 105 340 76 S405 95 440 83 S505 38 540 57 S605 88 640 108';
  const donePath = is30
    ? 'M40 158 C95 142 135 122 190 126 S280 98 340 104 S430 78 490 92 S575 72 640 84'
    : 'M40 145 C85 155 105 130 140 135 S205 160 240 145 S305 112 340 120 S405 135 440 116 S505 70 540 78 S605 125 640 140';
  const labels = is30 ? ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'Now'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  return `${titleBlock('Dashboard', `${formatDate(todayISO)} · ${escapeHtml(settings.clinic)}`, '<button class="add-btn" onclick="openModal({allowGuest:true})">＋ New Appointment</button>')}
    <div class="hero">
      <div class="hero-copy">
        <h1>Welcome Back, ${escapeHtml(settings.admin.split(' ')[0])}!</h1>
        <p>${upcoming.length} upcoming visits and ${inQueueCount} patients in today’s live queue.</p>
        <button class="primary" type="button" onclick="showPage('Appointments')">Manage Appointments →</button>
      </div>
      <img class="hero-art" src="assets/doctor-illustration.svg" alt="Clinova doctor illustration">
      <div class="hero-note">Care,<br>Connected</div>
    </div>
    <div class="stats">
      <div class="stat"><div class="stat-icon s1">▦</div><div><strong>${appointments.length}</strong><small>Tracked Appointments</small></div><span class="trend">Live</span></div>
      <div class="stat"><div class="stat-icon s2">♟</div><div><strong>${uniquePatients}</strong><small>Active Patients</small></div><span class="trend">+12%</span></div>
      <div class="stat"><div class="stat-icon s3">⚕</div><div><strong>${availableDocs}/${clinicDoctors.length}</strong><small>Doctors Available</small></div><span class="trend">On shift</span></div>
      <div class="stat"><div class="stat-icon s4">◷</div><div><strong>${inQueueCount}</strong><small>In Queue Now</small></div><span class="status confirmed">● Active</span></div>
    </div>
    <div class="grid">
      <section class="card">
        <div class="card-head">
          <h3>Appointment Overview</h3>
          <select id="chartRangeSelect" aria-label="Appointment chart range">
            <option value="7d"${!is30 ? ' selected' : ''}>Last 7 Days</option>
            <option value="30d"${is30 ? ' selected' : ''}>Last 30 Days</option>
          </select>
        </div>
        <div class="legend"><span><i style="background:#159b83"></i>Booked</span><span><i style="background:#3998df"></i>Completed</span></div>
        <div class="chart"><svg viewBox="0 0 650 200" preserveAspectRatio="none" role="img" aria-label="Appointment trends">
          <g stroke="#e8edf2" stroke-width="1"><path d="M40 20H640M40 65H640M40 110H640M40 155H640M40 190H640"/><path d="M40 15V190M140 15V190M240 15V190M340 15V190M440 15V190M540 15V190M640 15V190"/></g>
          <g fill="#718096" font-size="11">
            <text x="4" y="194">0</text><text x="0" y="159">50</text><text x="0" y="114">100</text><text x="0" y="69">150</text>
            ${labels.map((lbl, idx) => `<text x="${36 + idx * 98}" y="199" dy="15">${lbl}</text>`).join('')}
          </g>
          <path d="${bookedPath}" fill="none" stroke="#159b83" stroke-width="3"/>
          <path d="${donePath}" fill="none" stroke="#3998df" stroke-width="3"/>
          <path d="${bookedPath} L640 190 L40 190Z" fill="#159b83" opacity=".08"/>
        </svg></div>
      </section>
      <section class="card rating">
        <div class="card-head"><h3>Patient Satisfaction</h3></div>
        <div class="gauge"><svg viewBox="0 0 150 150" aria-hidden="true"><circle cx="75" cy="75" r="55" fill="none" stroke="#d9eeea" stroke-width="11" stroke-dasharray="173 346" stroke-linecap="round"/><circle cx="75" cy="75" r="55" fill="none" stroke="#159b83" stroke-width="11" stroke-dasharray="165 346" stroke-linecap="round"/></svg><b>96%</b></div>
        <small>Overall Rating</small><div class="stars">★★★★★</div><small>4.9 / 5.0 clinic average</small>
      </section>
      <section class="card appt-card">
        <div class="appt-head">Upcoming Schedule <button type="button" onclick="showPage('Appointments')">View All →</button></div>
        ${upcoming.length ? upcoming.map(a => `<div class="appt-row"><span class="time">${escapeHtml(a.time)}</span><span class="person">${escapeHtml(a.patient)}<small>${escapeHtml(a.doctor)} · ${escapeHtml(a.type)}</small></span><span class="status ${statusClass(a.status)}">${escapeHtml(a.status)}</span></div>`).join('') : '<div class="empty">No upcoming appointments yet.</div>'}
      </section>
    </div>
    <div class="quick-actions">
      <button class="quick" type="button" onclick="openModal({allowGuest:true})"><span>＋</span><strong>Book Slot</strong></button>
      <button class="quick" type="button" onclick="showPage('Queue Monitor')"><span>◷</span><strong>Live Queue</strong></button>
      <button class="quick" type="button" onclick="showPage('Doctors')"><span>⚕</span><strong>Doctor Roster</strong></button>
      <button class="quick" type="button" onclick="showPage('Medical Records')"><span>▤</span><strong>Add Record</strong></button>
      <button class="quick" type="button" onclick="toggleChat(true)"><span>AI</span><strong>Assistant</strong></button>
    </div>`;
}

async function updateAppointmentStatus(id, status) {
  const appt = appointments.find(a => String(a.id) === String(id));
  if (!appt) return;
  const previous = appt.status;
  appt.status = status;
  saveStorage('clinovaAppointments', appointments);

  if (supabaseConfigured && getAuthToken() && !String(id).startsWith('demo-')) {
    try {
      await requestApi(`/appointments/${encodeURIComponent(id)}`, { method: 'PATCH', body: { status } });
    } catch (err) {
      appt.status = previous;
      saveStorage('clinovaAppointments', appointments);
      showToast(err.message, 'error');
      render();
      return;
    }
  }

  addNotification(`${appt.patient}'s appointment marked as ${status}.`);
  window.dispatchEvent(new CustomEvent('clinova:appointments-updated'));
  showToast(`Updated ${appt.patient} → ${status}`, 'success');
  render();
}

async function updateDoctorAvailability(id, availability) {
  const doc = clinicDoctors.find(d => String(d.id) === String(id));
  if (!doc) return;
  doc.availability = availability;
  saveStorage('clinovaDoctors', clinicDoctors);
  renderLandingDoctors();

  if (supabaseConfigured && getAuthToken() && !String(id).startsWith('doc-')) {
    try {
      await requestApi(`/doctors/${encodeURIComponent(id)}`, { method: 'PATCH', body: { availability } });
    } catch (err) {
      showToast(err.message, 'error');
    }
  }
  addNotification(`${doc.name} status set to ${availability}.`);
  showToast(`${doc.name} is now ${availability}`, 'success');
  render();
}

function tablePage(page) {
  if (page === 'Appointments') {
    const statuses = ['All', 'Confirmed', 'Pending', 'In Queue', 'Consulting', 'Completed', 'Cancelled'];
    const filtered = appointmentFilter === 'All'
      ? appointments
      : appointments.filter(a => a.status === appointmentFilter);

    const rowsHtml = filtered.map(a => `
      <tr>
        <td><strong>${escapeHtml(a.patient)}</strong><br><small style="color:var(--muted)">${escapeHtml(a.phone || a.email || '')}</small></td>
        <td>${escapeHtml(a.doctor)}</td>
        <td>${escapeHtml(a.date)} · ${escapeHtml(formatTime12h(a.time))}</td>
        <td>${escapeHtml(a.type)}</td>
        <td><span class="status ${statusClass(a.status)}">${escapeHtml(a.status)}</span></td>
        <td>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${a.status === 'Pending' ? `<button type="button" class="row-action-btn" data-appt-status="${escapeHtml(a.id)}" data-next="Confirmed">Confirm</button>` : ''}
            ${['Pending', 'Confirmed'].includes(a.status) ? `<button type="button" class="row-action-btn" data-appt-status="${escapeHtml(a.id)}" data-next="In Queue">Queue</button>` : ''}
            ${a.status !== 'Completed' && a.status !== 'Cancelled' ? `<button type="button" class="row-action-btn" data-appt-status="${escapeHtml(a.id)}" data-next="Completed">Done</button>` : ''}
            ${a.status !== 'Cancelled' && a.status !== 'Completed' ? `<button type="button" class="row-action-btn danger" data-appt-status="${escapeHtml(a.id)}" data-next="Cancelled">Cancel</button>` : ''}
          </div>
        </td>
      </tr>
    `).join('');

    return `${titleBlock('Appointments', 'Confirm, queue, complete, or cancel clinic visits.', '<button class="add-btn" onclick="openModal({allowGuest:true})">＋ New Appointment</button>')}
      <section class="content-card">
        <div class="table-actions">
          <input id="tableSearch" placeholder="Search appointments..." oninput="filterTable()">
          <div class="portal-tabs">
            ${statuses.map(s => `<button type="button" class="portal-tab${appointmentFilter === s ? ' is-active' : ''}" data-staff-appt-filter="${s}">${s}</button>`).join('')}
          </div>
        </div>
        <div class="table-wrap"><table id="dataTable"><thead><tr><th>Patient</th><th>Doctor</th><th>Date &amp; Time</th><th>Type</th><th>Status</th><th>Actions</th></tr></thead><tbody>${rowsHtml}</tbody></table>
        <div class="empty" id="noTableResults" ${filtered.length ? 'hidden' : ''}>No matching appointments found.</div></div>
      </section>`;
  }

  if (page === 'Patients') {
    const patientMap = new Map();
    appointments.forEach(a => {
      const key = `${a.patient}|${a.phone || a.email || ''}`;
      if (!patientMap.has(key)) {
        patientMap.set(key, { name: a.patient, contact: a.phone || a.email || '—', lastVisit: a.date, visits: 1, lastType: a.type });
      } else {
        const entry = patientMap.get(key);
        entry.visits += 1;
        if (a.date > entry.lastVisit) {
          entry.lastVisit = a.date;
          entry.lastType = a.type;
        }
      }
    });
    const list = [...patientMap.values()];
    return `${titleBlock('Patients', 'Patient roster derived from clinic appointments and profiles.')}
      <section class="content-card">
        <div class="table-actions"><input id="tableSearch" placeholder="Search patients..." oninput="filterTable()"><span style="color:var(--muted);font-size:12px">${list.length} patients</span></div>
        <div class="table-wrap"><table id="dataTable"><thead><tr><th>Patient</th><th>Contact</th><th>Visits</th><th>Last Visit</th><th>Last Department</th><th>Action</th></tr></thead>
        <tbody>${list.map(p => `<tr><td><strong>${escapeHtml(p.name)}</strong></td><td>${escapeHtml(p.contact)}</td><td>${p.visits}</td><td>${escapeHtml(p.lastVisit)}</td><td>${escapeHtml(p.lastType)}</td><td><button type="button" class="row-action-btn" onclick="openModal({allowGuest:true})">Book visit</button></td></tr>`).join('')}</tbody></table>
        <div class="empty" id="noTableResults" hidden>No matching patients found.</div></div>
      </section>`;
  }

  if (page === 'Doctors') {
    return `${titleBlock('Doctors', 'Update doctor availability in real time and schedule consultations.')}
      <section class="content-card">
        <div class="table-actions"><input id="tableSearch" placeholder="Search doctors..." oninput="filterTable()"><span style="color:var(--muted);font-size:12px">${clinicDoctors.length} doctors</span></div>
        <div class="table-wrap"><table id="dataTable"><thead><tr><th>Doctor</th><th>Specialty</th><th>Working Hours</th><th>Fee</th><th>Availability</th><th>Quick Book</th></tr></thead>
        <tbody>${clinicDoctors.map(d => `
          <tr>
            <td><strong>${escapeHtml(d.name)}</strong><br><small style="color:var(--muted)">★ ${escapeHtml(d.rating)} · ${escapeHtml(d.experience)}</small></td>
            <td>${escapeHtml(d.specialty)}</td>
            <td>${escapeHtml(d.workingHours)}</td>
            <td>₹${escapeHtml(d.consultationFee)}</td>
            <td>
              <select data-doctor-avail="${escapeHtml(d.id)}" aria-label="Availability for ${escapeHtml(d.name)}" style="padding:6px 9px;border:1px solid var(--line);border-radius:8px;background:#fff">
                ${['Available', 'In consultation', 'On break', 'Off duty'].map(opt => `<option${d.availability === opt ? ' selected' : ''}>${opt}</option>`).join('')}
              </select>
            </td>
            <td><button type="button" class="add-btn" onclick="openModal({doctor:'${escapeHtml(d.name)}',allowGuest:true})">Book slot</button></td>
          </tr>`).join('')}
        </tbody></table>
        <div class="empty" id="noTableResults" hidden>No matching doctors found.</div></div>
      </section>`;
  }

  return `${titleBlock('Medical Records', 'Review visit summaries and add clinical notes.', '<button type="button" class="add-btn" onclick="openAddRecordModal()">＋ Add Record</button>')}
    <section class="content-card">
      <div class="table-actions"><input id="tableSearch" placeholder="Search medical records..." oninput="filterTable()"><span style="color:var(--muted);font-size:12px">${medicalRecords.length} records</span></div>
      <div class="table-wrap"><table id="dataTable"><thead><tr><th>Record ID</th><th>Patient</th><th>Doctor</th><th>Department</th><th>Date</th><th>Summary</th></tr></thead>
      <tbody>${medicalRecords.map(r => `
        <tr>
          <td><strong>${escapeHtml(r.record_code)}</strong></td>
          <td>${escapeHtml(r.patient_name)}</td>
          <td>${escapeHtml(r.doctor_name)}</td>
          <td>${escapeHtml(r.department)}</td>
          <td>${escapeHtml(r.visit_date)}</td>
          <td><button type="button" class="row-action-btn" data-view-record="${escapeHtml(r.id)}">View details</button></td>
        </tr>`).join('')}
      </tbody></table>
      <div class="empty" id="noTableResults" hidden>No matching records found.</div></div>
    </section>`;
}

function openAddRecordModal() {
  openInfoModal('Add Visit Summary', `
    <form id="newRecordForm" class="form-grid">
      <div class="field"><label for="recPatient">Patient name</label><input id="recPatient" name="patientName" required placeholder="Patient full name"></div>
      <div class="field"><label for="recDoctor">Doctor</label><select id="recDoctor" name="doctorName">${clinicDoctors.map(d => `<option>${escapeHtml(d.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="recDept">Department</label><input id="recDept" name="department" required value="General Checkup"></div>
      <div class="field"><label for="recDate">Visit date</label><input id="recDate" name="visitDate" type="date" value="${todayISO}" required></div>
      <div class="field full"><label for="recSummary">Clinical summary</label><input id="recSummary" name="summary" required placeholder="Findings and observations..."></div>
      <div class="field full"><label for="recRx">Prescription / next steps</label><input id="recRx" name="prescription" placeholder="Medications or follow-up..."></div>
    </form>
  `, `
    <button type="button" class="cancel" onclick="closeInfoModal()">Cancel</button>
    <button type="button" class="add-btn" id="submitRecordBtn">Save Record</button>
  `);

  document.getElementById('submitRecordBtn').addEventListener('click', async () => {
    const form = document.getElementById('newRecordForm');
    if (!form.reportValidity()) return;
    const values = Object.fromEntries(new FormData(form));
    let created = {
      id: `rec-${Date.now()}`,
      record_code: `MR-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`,
      patient_name: values.patientName,
      doctor_name: values.doctorName,
      department: values.department,
      visit_date: values.visitDate,
      summary: values.summary,
      prescription: values.prescription || ''
    };

    if (supabaseConfigured && getAuthToken()) {
      try {
        const res = await requestApi('/records', { body: values });
        if (res.record) created = res.record;
      } catch (err) {
        showToast(err.message, 'error');
        return;
      }
    }

    medicalRecords.unshift(created);
    saveStorage('clinovaRecords', medicalRecords);
    addNotification(`Added medical record ${created.record_code} for ${created.patient_name}.`);
    closeInfoModal();
    showToast(`Saved record ${created.record_code}`, 'success');
    render();
  });
}

function viewRecordDetails(id) {
  const rec = medicalRecords.find(r => String(r.id) === String(id));
  if (!rec) return;
  openInfoModal(`Medical Record · ${escapeHtml(rec.record_code)}`, `
    <div class="info-record-card">
      <p><strong>Patient:</strong> ${escapeHtml(rec.patient_name)}<br>
      <strong>Clinician:</strong> ${escapeHtml(rec.doctor_name)} (${escapeHtml(rec.department)})<br>
      <strong>Visit Date:</strong> ${escapeHtml(rec.visit_date)}</p>
      <p><strong>Clinical Summary:</strong><br>${escapeHtml(rec.summary || 'No notes recorded.')}</p>
      <p style="margin-bottom:0"><strong>Prescription / Plan:</strong><br>${escapeHtml(rec.prescription || 'None issued.')}</p>
    </div>
  `);
}

function queuePage() {
  const queueItems = appointments
    .filter(a => ['Consulting', 'In Queue', 'Confirmed', 'Pending'].includes(a.status))
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

  const waiting = queueItems.filter(a => a.status === 'In Queue' || a.status === 'Confirmed').length;
  const consulting = queueItems.filter(a => a.status === 'Consulting').length;

  return `${titleBlock('Live Queue Monitor', 'Advance checked-in patients from waiting to consultation in real time.')}
    <div class="stats">
      <div class="stat"><div class="stat-icon s4">◷</div><div><strong>${waiting}</strong><small>Waiting / Confirmed</small></div></div>
      <div class="stat"><div class="stat-icon s1">✓</div><div><strong>${consulting}</strong><small>Currently Consulting</small></div></div>
      <div class="stat"><div class="stat-icon s2">⌛</div><div><strong>${Math.max(5, waiting * 6)} min</strong><small>Est. Wait Time</small></div></div>
      <div class="stat"><div class="stat-icon s3">⚕</div><div><strong>${clinicDoctors.filter(d => d.availability === 'Available').length}</strong><small>Available Doctors</small></div></div>
    </div>
    <section class="content-card">
      <div class="card-head"><h3>Active Patient Queue</h3><span class="status confirmed">● LIVE</span></div>
      <div class="table-wrap"><table><thead><tr><th>Token</th><th>Patient</th><th>Doctor</th><th>Slot</th><th>Status</th><th>Queue Control</th></tr></thead>
      <tbody>${queueItems.length ? queueItems.map((item, idx) => `
        <tr>
          <td>#${String(idx + 1).padStart(3, '0')}</td>
          <td><strong>${escapeHtml(item.patient)}</strong></td>
          <td>${escapeHtml(item.doctor)}</td>
          <td>${escapeHtml(item.date)} · ${escapeHtml(formatTime12h(item.time))}</td>
          <td><span class="status ${statusClass(item.status)}">${escapeHtml(item.status)}</span></td>
          <td>
            <div style="display:flex;gap:6px">
              ${item.status !== 'Consulting' ? `<button type="button" class="row-action-btn" data-appt-status="${escapeHtml(item.id)}" data-next="Consulting">Call In</button>` : ''}
              <button type="button" class="row-action-btn" data-appt-status="${escapeHtml(item.id)}" data-next="Completed">Complete</button>
            </div>
          </td>
        </tr>`).join('') : '<tr><td colspan="6"><div class="empty">Queue is clear. Book or confirm an appointment to add patients.</div></td></tr>'}
      </tbody></table></div>
    </section>`;
}

function notificationsPage() {
  return `${titleBlock('Notifications', 'Live clinic activity generated by bookings, queue updates, and roster changes.', '<button type="button" class="add-btn" id="markAllReadBtn">Mark all read</button>')}
    <section class="content-card">
      ${notifications.length ? notifications.map(n => `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 8px;border-bottom:1px solid var(--line);opacity:${n.read ? '.65' : '1'}">
          <div>
            <strong>${n.read ? '' : '● '}</strong>${escapeHtml(n.text)}
            <small style="display:block;color:var(--muted);margin-top:4px">${escapeHtml(n.time)}</small>
          </div>
          ${n.read ? '<span class="status confirmed">Read</span>' : `<button type="button" class="row-action-btn" data-mark-read="${escapeHtml(n.id)}">Mark read</button>`}
        </div>`).join('') : '<div class="empty">No notifications yet.</div>'}
    </section>`;
}

function exportAppointmentsCsv() {
  const headers = ['Patient', 'Doctor', 'Date', 'Time', 'Type', 'Status', 'Phone'];
  const lines = [
    headers.join(','),
    ...appointments.map(a => [a.patient, a.doctor, a.date, a.time, a.type, a.status, a.phone || '']
      .map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `clinova-appointments-${todayISO}.csv`;
  link.click();
  URL.revokeObjectURL(url);
  showToast('Exported appointments CSV', 'success');
}

function reportsPage() {
  const confirmed = appointments.filter(a => ['Confirmed', 'Completed', 'Consulting', 'In Queue'].includes(a.status)).length;
  const rate = appointments.length ? Math.round((confirmed / appointments.length) * 100) : 0;
  const estRevenue = appointments.filter(a => a.status !== 'Cancelled').length * 600;

  return `${titleBlock('Reports & Analytics', 'Live metrics computed from your clinic schedule.', '<button type="button" class="add-btn" id="exportCsvBtn">Export CSV</button>')}
    <div class="stats">
      <div class="stat"><div class="stat-icon s1">▦</div><div><strong>${appointments.length}</strong><small>Total Appointments</small></div></div>
      <div class="stat"><div class="stat-icon s2">₹</div><div><strong>₹${estRevenue.toLocaleString()}</strong><small>Estimated Consultations</small></div></div>
      <div class="stat"><div class="stat-icon s3">✓</div><div><strong>${rate}%</strong><small>Active / Confirmed Rate</small></div></div>
      <div class="stat"><div class="stat-icon s4">★</div><div><strong>4.9</strong><small>Patient Satisfaction</small></div></div>
    </div>
    <section class="content-card">
      <h3>Clinic Operational Summary</h3>
      <p style="color:var(--muted);line-height:1.7">Report generated for <strong>${escapeHtml(settings.clinic)}</strong> on ${formatDate(todayISO)}. Use Export CSV to download all tracked appointments or print a hard copy.</p>
      <button type="button" class="add-btn" onclick="window.print()">Print Summary</button>
    </section>`;
}

function settingsPage() {
  return `${titleBlock('Settings', 'Manage clinic profile details synced with Supabase when connected.')}
    <section class="content-card"><h3>Clinic Profile</h3>
      <form id="settingsForm" class="form-grid" style="max-width:650px;margin-top:18px">
        <div class="field"><label for="settingClinic">Clinic name</label><input id="settingClinic" name="clinic" value="${escapeHtml(settings.clinic)}" required></div>
        <div class="field"><label for="settingAdmin">Admin name</label><input id="settingAdmin" name="admin" value="${escapeHtml(settings.admin)}" required></div>
        <div class="field"><label for="settingEmail">Contact email</label><input id="settingEmail" name="email" type="email" value="${escapeHtml(settings.email)}" required></div>
        <div class="field"><label for="settingPhone">Contact phone</label><input id="settingPhone" name="phone" type="tel" value="${escapeHtml(settings.phone)}" required></div>
        <div class="field full"><button class="add-btn" type="submit">Save Changes</button></div>
      </form>
    </section>`;
}

function render() {
  const page = document.getElementById('pageContent');
  if (!page) return;
  if (currentPage === 'Dashboard') page.innerHTML = dashboard();
  else if (['Appointments', 'Patients', 'Doctors', 'Medical Records'].includes(currentPage)) page.innerHTML = tablePage(currentPage);
  else if (currentPage === 'Queue Monitor') page.innerHTML = queuePage();
  else if (currentPage === 'Notifications') page.innerHTML = notificationsPage();
  else if (currentPage === 'Reports') page.innerHTML = reportsPage();
  else page.innerHTML = settingsPage();

  const rangeSelect = document.getElementById('chartRangeSelect');
  if (rangeSelect) {
    rangeSelect.addEventListener('change', () => {
      chartRange = rangeSelect.value;
      render();
    });
  }
  const markAllBtn = document.getElementById('markAllReadBtn');
  if (markAllBtn) {
    markAllBtn.addEventListener('click', () => {
      notifications.forEach(n => { n.read = true; });
      saveStorage('clinovaNotifications', notifications);
      updateNotificationBadges();
      render();
      showToast('All notifications marked as read', 'success');
    });
  }
  const csvBtn = document.getElementById('exportCsvBtn');
  if (csvBtn) csvBtn.addEventListener('click', exportAppointmentsCsv);
}

function filterTable() {
  const input = document.getElementById('tableSearch');
  const table = document.getElementById('dataTable');
  if (!input || !table) return;
  const query = input.value.trim().toLowerCase();
  let visible = 0;
  table.querySelectorAll('tbody tr').forEach(row => {
    const match = row.innerText.toLowerCase().includes(query);
    row.hidden = !match;
    if (match) visible += 1;
  });
  const empty = document.getElementById('noTableResults');
  if (empty) empty.hidden = visible !== 0;
}

/* AI Assistant (both landing preview & floating drawer) */
function buildAssistantReply(message) {
  const text = message.toLowerCase();
  const availDocs = clinicDoctors.filter(d => d.availability === 'Available');
  const waitingCount = appointments.filter(a => a.status === 'In Queue' || a.status === 'Confirmed').length;

  if (text.includes('dental') || text.includes('tooth')) {
    return {
      text: 'Dr. Rahul Mehta (Dental Surgeon) is accepting appointments from 10:00 AM to 06:00 PM (₹650). Would you like to reserve a slot?',
      actionLabel: 'Book Dr. Rahul Mehta →',
      action: () => handleBookEntry({ doctor: 'Dr. Rahul Mehta' })
    };
  }
  if (text.includes('heart') || text.includes('cardio') || text.includes('chest')) {
    return {
      text: 'Dr. Neha Verma (Cardiologist) handles cardiology consultations. For severe or acute chest pain, please seek immediate emergency medical attention.',
      actionLabel: 'Book Cardiology Consult →',
      action: () => handleBookEntry({ doctor: 'Dr. Neha Verma' })
    };
  }
  if (text.includes('doctor') || text.includes('available') || text.includes('who')) {
    const names = availDocs.map(d => `${d.name} (${d.specialty})`).join(', ') || 'All doctors are currently in consultation';
    return {
      text: `Currently available: ${names}. You can pick any open slot right now.`,
      actionLabel: 'Open Slot Picker →',
      action: () => handleBookEntry()
    };
  }
  if (text.includes('queue') || text.includes('wait')) {
    return {
      text: `There are currently ${waitingCount} active/waiting patients in today’s queue, with an estimated wait time of ${Math.max(5, waitingCount * 6)} minutes.`,
      actionLabel: 'Open Queue Monitor →',
      action: () => {
        document.querySelector('[data-open-staff]')?.click();
        showPage('Queue Monitor');
      }
    };
  }
  if (text.includes('book') || text.includes('appointment') || text.includes('slot')) {
    return {
      text: `I can open our conflict-free slot picker for ${todayISO}. Select your doctor and preferred time chip.`,
      actionLabel: 'Book Appointment Now →',
      action: () => handleBookEntry()
    };
  }
  return {
    text: `I can help check available doctors (${availDocs.length} ready), estimate queue wait times (${Math.max(5, waitingCount * 6)} min), or book an appointment.`,
    actionLabel: 'Book an Appointment →',
    action: () => handleBookEntry()
  };
}

function appendChatMessage(container, message, isUser = false, actionMeta = null) {
  if (!container) return;
  const div = document.createElement('div');
  div.className = isUser ? 'console-msg user' : 'console-msg bot';
  div.textContent = message;
  if (actionMeta && actionMeta.actionLabel) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'console-inline-btn';
    btn.textContent = actionMeta.actionLabel;
    btn.addEventListener('click', actionMeta.action);
    div.appendChild(document.createElement('br'));
    div.appendChild(btn);
  }
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

function toggleChat(forceOpen) {
  const chat = document.getElementById('chat');
  if (!chat) return;
  const isHidden = getComputedStyle(chat).display === 'none';
  const open = typeof forceOpen === 'boolean' ? forceOpen : isHidden;
  chat.style.display = open ? 'block' : 'none';
  if (open) document.getElementById('chatInput')?.focus();
}

function chatQuick(message) {
  const input = document.getElementById('chatInput');
  if (input) input.value = '';
  sendChat(message);
}

function sendChat(message) {
  const body = document.getElementById('chatBody');
  if (!body) return;
  const userBubble = document.createElement('div');
  userBubble.className = 'bubble';
  userBubble.style.cssText = 'margin-left:28px;background:#dff5ef;border-color:#bfe8de';
  userBubble.textContent = message;
  body.appendChild(userBubble);

  const reply = buildAssistantReply(message);
  window.setTimeout(() => {
    const botBubble = document.createElement('div');
    botBubble.className = 'bubble';
    botBubble.textContent = reply.text;
    if (reply.actionLabel) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'console-inline-btn';
      btn.textContent = reply.actionLabel;
      btn.addEventListener('click', reply.action);
      botBubble.appendChild(document.createElement('br'));
      botBubble.appendChild(btn);
    }
    body.appendChild(botBubble);
    body.scrollTop = body.scrollHeight;
  }, 220);
  body.scrollTop = body.scrollHeight;
}

/* Event Wiring */
document.getElementById('appointmentDoctor')?.addEventListener('change', () => refreshSlotPicker());
document.getElementById('appointmentDate')?.addEventListener('change', () => refreshSlotPicker());

document.getElementById('appointmentForm')?.addEventListener('submit', async event => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.currentTarget));
  if (!values.time) {
    showToast('Please select an available time slot.', 'error');
    return;
  }

  const saveBtn = document.getElementById('saveAppointmentBtn');
  saveBtn.disabled = true;

  try {
    const rescheduleId = values.rescheduleId;
    if (rescheduleId) {
      let updated = null;
      if (supabaseConfigured && getAuthToken() && !String(rescheduleId).startsWith('demo-')) {
        const res = await requestApi(`/appointments/${encodeURIComponent(rescheduleId)}`, {
          method: 'PATCH',
          body: { date: values.date, time: values.time, notes: values.notes || '' }
        });
        updated = res.appointment;
      }
      const idx = appointments.findIndex(a => String(a.id) === String(rescheduleId));
      if (idx !== -1) {
        appointments[idx] = updated || {
          ...appointments[idx],
          date: values.date,
          time: values.time,
          notes: values.notes || '',
          status: 'Confirmed'
        };
      }
      saveStorage('clinovaAppointments', appointments);
      addNotification(`Rescheduled ${values.patient} to ${values.date} at ${formatTime12h(values.time)}.`);
      showToast('Appointment rescheduled successfully.', 'success');
    } else {
      let created = {
        id: `demo-${Date.now()}`,
        patient: values.patient.trim(),
        phone: values.phone.trim(),
        email: activePatient?.email || '',
        doctor: values.doctor,
        type: values.type,
        date: values.date,
        time: values.time,
        notes: (values.notes || '').trim(),
        status: 'Confirmed'
      };

      if (supabaseConfigured && getAuthToken()) {
        const res = await requestApi('/appointments', { body: created });
        if (res.appointment) created = res.appointment;
      }

      appointments.unshift(created);
      saveStorage('clinovaAppointments', appointments);
      addNotification(`Booked ${created.type} for ${created.patient} with ${created.doctor} on ${created.date} at ${formatTime12h(created.time)}.`);
      showToast(
        supabaseConfigured && getAuthToken()
          ? 'Appointment confirmed and saved to Supabase!'
          : 'Appointment booked in demo mode.',
        'success'
      );
    }

    closeModal();
    event.currentTarget.reset();
    window.dispatchEvent(new CustomEvent('clinova:appointments-updated'));
    render();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    saveBtn.disabled = false;
  }
});

document.getElementById('pageContent')?.addEventListener('click', event => {
  const statusBtn = event.target.closest('[data-appt-status]');
  if (statusBtn) {
    updateAppointmentStatus(statusBtn.dataset.apptStatus, statusBtn.dataset.next);
    return;
  }
  const filterBtn = event.target.closest('[data-staff-appt-filter]');
  if (filterBtn) {
    appointmentFilter = filterBtn.dataset.staffApptFilter;
    render();
    return;
  }
  const viewRecBtn = event.target.closest('[data-view-record]');
  if (viewRecBtn) {
    viewRecordDetails(viewRecBtn.dataset.viewRecord);
    return;
  }
  const readBtn = event.target.closest('[data-mark-read]');
  if (readBtn) {
    const item = notifications.find(n => n.id === readBtn.dataset.markRead);
    if (item) item.read = true;
    saveStorage('clinovaNotifications', notifications);
    updateNotificationBadges();
    render();
  }
});

document.getElementById('pageContent')?.addEventListener('change', event => {
  const docSelect = event.target.closest('[data-doctor-avail]');
  if (docSelect) {
    updateDoctorAvailability(docSelect.dataset.doctorAvail, docSelect.value);
  }
});

document.getElementById('pageContent')?.addEventListener('submit', async event => {
  if (event.target.id !== 'settingsForm') return;
  event.preventDefault();
  const updated = Object.fromEntries(new FormData(event.target));
  if (supabaseConfigured && getAuthToken()) {
    try {
      const res = await requestApi('/settings', { method: 'PUT', body: updated });
      if (res.settings) Object.assign(updated, res.settings);
    } catch (err) {
      showToast(err.message, 'error');
      return;
    }
  }
  settings = updated;
  saveStorage('clinovaSettings', settings);
  applySettingsToChrome();
  showToast('Clinic settings saved.', 'success');
});

document.getElementById('nav')?.addEventListener('click', event => {
  const button = event.target.closest('button[data-page]');
  if (button) showPage(button.dataset.page);
});

document.getElementById('dashboardMenuToggle')?.addEventListener('click', () => {
  setDashboardNavOpen(!document.getElementById('adminApp').classList.contains('nav-open'));
});
document.getElementById('dashboardScrim')?.addEventListener('click', () => setDashboardNavOpen(false));

document.getElementById('globalSearch')?.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || !event.currentTarget.value.trim()) return;
  const query = event.currentTarget.value.trim().toLowerCase();
  const inAppts = appointments.some(a => Object.values(a).join(' ').toLowerCase().includes(query));
  const inDocs = clinicDoctors.some(d => Object.values(d).join(' ').toLowerCase().includes(query));
  const inRecs = medicalRecords.some(r => Object.values(r).join(' ').toLowerCase().includes(query));
  const targetPage = inAppts ? 'Appointments' : inDocs ? 'Doctors' : inRecs ? 'Medical Records' : 'Patients';
  showPage(targetPage);
  const tableSearch = document.getElementById('tableSearch');
  if (tableSearch) {
    tableSearch.value = event.currentTarget.value.trim();
    filterTable();
  }
});

document.getElementById('chatForm')?.addEventListener('submit', event => {
  event.preventDefault();
  const input = document.getElementById('chatInput');
  const message = input.value.trim();
  if (!message) return;
  sendChat(message);
  input.value = '';
});

/* Landing Page Interactive Click Handlers */
document.querySelectorAll('[data-quick-book]').forEach(btn => {
  btn.addEventListener('click', () => handleBookEntry());
});

document.querySelectorAll('[data-hero-slot]').forEach(btn => {
  btn.addEventListener('click', () => {
    handleBookEntry({
      doctor: btn.dataset.heroDoctor,
      time: btn.dataset.heroSlot,
      date: todayISO
    });
  });
});

document.querySelectorAll('[data-feature-action]').forEach(card => {
  const trigger = () => {
    const action = card.dataset.featureAction;
    if (action === 'book') handleBookEntry();
    else if (action === 'auth') window.dispatchEvent(new CustomEvent('clinova:open-auth', { detail: { mode: 'register' } }));
    else if (action === 'doctors') document.getElementById('doctors')?.scrollIntoView({ behavior: 'smooth' });
    else if (action === 'ai') document.getElementById('ai-receptionist')?.scrollIntoView({ behavior: 'smooth' });
    else if (action === 'queue') {
      document.querySelector('[data-open-staff]')?.click();
      showPage('Queue Monitor');
    } else if (action === 'records') {
      document.querySelector('[data-open-staff]')?.click();
      showPage('Medical Records');
    }
  };
  card.addEventListener('click', trigger);
  card.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      trigger();
    }
  });
});

document.querySelectorAll('[data-ai-preview]').forEach(chip => {
  chip.addEventListener('click', () => {
    const prompt = chip.dataset.aiPreview;
    const container = document.getElementById('aiConsoleMessages');
    appendChatMessage(container, prompt, true);
    const reply = buildAssistantReply(prompt);
    window.setTimeout(() => appendChatMessage(container, reply.text, false, reply), 180);
  });
});

document.getElementById('aiPreviewForm')?.addEventListener('submit', event => {
  event.preventDefault();
  const input = document.getElementById('aiPreviewInput');
  const prompt = input.value.trim();
  if (!prompt) return;
  input.value = '';
  const container = document.getElementById('aiConsoleMessages');
  appendChatMessage(container, prompt, true);
  const reply = buildAssistantReply(prompt);
  window.setTimeout(() => appendChatMessage(container, reply.text, false, reply), 180);
});

document.querySelectorAll('[data-info-modal]').forEach(btn => {
  btn.addEventListener('click', () => openLegalModal(btn.dataset.infoModal));
});

document.getElementById('modalBg')?.addEventListener('click', event => {
  if (event.target.id === 'modalBg') closeModal();
});
document.getElementById('infoModalBg')?.addEventListener('click', event => {
  if (event.target.id === 'infoModalBg') closeInfoModal();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    closeModal();
    closeInfoModal();
  }
});

window.addEventListener('clinova:patient-updated', event => {
  activePatient = event.detail;
});
window.addEventListener('clinova:patient-signed-out', () => {
  activePatient = null;
});

async function bootstrapClinicData() {
  try {
    const health = await requestApi('/health', { token: '' });
    supabaseConfigured = Boolean(health.supabaseConfigured);
    window.clinovaSupabaseConfigured = supabaseConfigured;
    window.dispatchEvent(new CustomEvent('clinova:health-checked', { detail: health }));

    if (supabaseConfigured) {
      const [docRes, setRes] = await Promise.allSettled([
        requestApi('/doctors', { token: '' }),
        requestApi('/settings', { token: '' })
      ]);
      if (docRes.status === 'fulfilled' && Array.isArray(docRes.value.doctors) && docRes.value.doctors.length) {
        clinicDoctors = docRes.value.doctors;
        saveStorage('clinovaDoctors', clinicDoctors);
      }
      if (setRes.status === 'fulfilled' && setRes.value.settings) {
        settings = { ...settings, ...setRes.value.settings };
        saveStorage('clinovaSettings', settings);
      }
    }
  } catch {
    supabaseConfigured = false;
    window.clinovaSupabaseConfigured = false;
  }

  renderLandingDoctors();
  applySettingsToChrome();
  updateNotificationBadges();
  render();
}

window.clinovaApp = {
  requestApi,
  showToast,
  openModal,
  openInfoModal,
  closeInfoModal,
  handleBookEntry,
  getAppointments: () => appointments,
  setAppointments: next => {
    appointments = next;
    saveStorage('clinovaAppointments', appointments);
    render();
  },
  getDoctors: () => clinicDoctors,
  getRecords: () => medicalRecords,
  updateAppointmentStatus,
  isSupabaseConfigured: () => supabaseConfigured
};

window.openModal = openModal;
window.closeModal = closeModal;
window.closeInfoModal = closeInfoModal;
window.toggleChat = toggleChat;
window.chatQuick = chatQuick;
window.showPage = showPage;

renderLandingDoctors();
applySettingsToChrome();
updateNotificationBadges();
render();
bootstrapClinicData();
