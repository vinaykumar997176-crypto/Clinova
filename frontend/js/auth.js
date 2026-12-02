const siteHeader = document.getElementById('siteHeader');
const landingPage = document.getElementById('landingPage');
const landingFooter = document.getElementById('legal');
const authShell = document.getElementById('authShell');
const patientPortal = document.getElementById('patientPortal');
const adminApp = document.getElementById('adminApp');

const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const emailOtpRequestForm = document.getElementById('emailOtpRequestForm');
const emailOtpVerifyForm = document.getElementById('emailOtpVerifyForm');
const verifyPendingBox = document.getElementById('verifyPendingBox');
const authFeedback = document.getElementById('authFeedback');
const supabaseStatusBanner = document.getElementById('supabaseStatusBanner');

let authMode = 'login';
let pendingEmailOtpTarget = '';
let pendingVerifyEmail = '';
let pendingBookingIntent = null;
let portalApptFilter = 'upcoming';
let resendOtpTimer = null;

function appApi() {
  return window.clinovaApp;
}

function showFeedback(message, isSuccess = false) {
  authFeedback.textContent = message || '';
  authFeedback.classList.toggle('success', Boolean(isSuccess));
}

function setButtonBusy(button, busy, label) {
  if (!button) return;
  button.disabled = busy;
  if (busy) {
    button.dataset.origLabel = button.textContent;
    button.textContent = label;
  } else if (button.dataset.origLabel) {
    button.textContent = button.dataset.origLabel;
    delete button.dataset.origLabel;
  }
}

function setAuthMode(mode = 'login') {
  authMode = mode;
  showFeedback('');
  verifyPendingBox.hidden = true;

  document.querySelectorAll('.auth-tab').forEach(tab => {
    const active = tab.dataset.authMode === mode;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
  });

  loginForm.hidden = mode !== 'login';
  registerForm.hidden = mode !== 'register';
  emailOtpRequestForm.hidden = mode !== 'otp';
  emailOtpVerifyForm.hidden = true;

  const titleEl = document.getElementById('authTitle');
  const subEl = document.getElementById('authSubtitle');
  if (mode === 'register') {
    titleEl.textContent = 'Create your patient account';
    subEl.textContent = 'Register with your email to reserve open doctor slots and sync appointments with Supabase.';
  } else if (mode === 'otp') {
    titleEl.textContent = 'Passwordless email sign-in';
    subEl.textContent = 'Enter your email address and we will send a 6-digit verification code.';
  } else {
    titleEl.textContent = 'Sign in to MediVoice AI';
    subEl.textContent = 'Use your registered email address and password to access your patient portal.';
  }
}

function closeSiteMenu() {
  const menu = document.getElementById('siteNavLinks');
  const toggle = document.getElementById('siteMenuToggle');
  menu?.classList.remove('is-open');
  toggle?.setAttribute('aria-expanded', 'false');
}

function showLandingPage(target = 'home') {
  window.clearInterval(resendOtpTimer);
  landingPage.hidden = false;
  landingFooter.hidden = false;
  siteHeader.hidden = false;
  authShell.hidden = true;
  patientPortal.hidden = true;
  adminApp.hidden = true;
  adminApp.classList.remove('nav-open');
  closeSiteMenu();
  const section = document.getElementById(target) || document.getElementById('home');
  section?.scrollIntoView({ behavior: 'auto', block: 'start' });
}

function showStaffDashboard() {
  landingPage.hidden = true;
  landingFooter.hidden = true;
  siteHeader.hidden = true;
  authShell.hidden = true;
  patientPortal.hidden = true;
  adminApp.hidden = false;
  closeSiteMenu();
  window.scrollTo({ top: 0 });
}

function showAuthScreen(mode = 'login', bookingIntent = null) {
  if (bookingIntent) pendingBookingIntent = bookingIntent;
  const token = sessionStorage.getItem('clinovaAuthToken');
  if (token) {
    restoreSession().then(ok => {
      if (!ok) showAuthScreen(mode, bookingIntent);
    });
    return;
  }

  landingPage.hidden = true;
  landingFooter.hidden = true;
  siteHeader.hidden = true;
  patientPortal.hidden = true;
  adminApp.hidden = true;
  authShell.hidden = false;
  closeSiteMenu();
  setAuthMode(mode);
  updateSupabaseBanner();
  window.scrollTo({ top: 0 });
}

function updateSupabaseBanner() {
  if (!supabaseStatusBanner) return;
  const configured = Boolean(window.clinovaSupabaseConfigured);
  if (configured) {
    supabaseStatusBanner.hidden = true;
    return;
  }
  supabaseStatusBanner.hidden = false;
  supabaseStatusBanner.innerHTML = '<strong>Supabase setup pending:</strong> Add <code>SUPABASE_URL</code> and <code>SUPABASE_ANON_KEY</code> in <code>backend/.env</code> and run <code>backend/supabase/schema.sql</code> to enable live email registration. You can still preview booking and the staff console below.';
}

async function syncPatientAppointmentsFromCloud(user) {
  if (!window.clinovaSupabaseConfigured || !sessionStorage.getItem('clinovaAuthToken')) return;
  try {
    const data = await appApi().requestApi('/appointments');
    if (Array.isArray(data.appointments)) {
      const existing = appApi().getAppointments().filter(a => String(a.id).startsWith('demo-'));
      const cloudIds = new Set(data.appointments.map(a => String(a.id)));
      const merged = [
        ...data.appointments,
        ...existing.filter(a => !cloudIds.has(String(a.id)))
      ];
      appApi().setAppointments(merged);
    }
  } catch (err) {
    appApi().showToast(err.message, 'error');
  }
}

function renderPatientPortalAppointments(user) {
  const container = document.getElementById('patientAppointments');
  const countEl = document.getElementById('patientAppointmentCount');
  const noteEl = document.getElementById('portalStorageNote');
  if (!container || !countEl) return;

  if (noteEl) {
    noteEl.textContent = window.clinovaSupabaseConfigured
      ? 'Appointments are synced with Supabase Postgres for your email account.'
      : 'Running in browser demo storage until Supabase keys are added.';
  }

  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')
  ].join('-');

  const all = appApi().getAppointments().filter(item => {
    if (!user) return true;
    if (item.patientId && user.id && item.patientId === user.id) return true;
    if (item.email && user.email && item.email.toLowerCase() === user.email.toLowerCase()) return true;
    if (!item.patientId && !item.email && user.name && item.patient === user.name) return true;
    return false;
  });

  const filtered = all.filter(item => {
    if (portalApptFilter === 'cancelled') return item.status === 'Cancelled';
    if (portalApptFilter === 'past') return item.status !== 'Cancelled' && (item.date < today || item.status === 'Completed');
    return item.status !== 'Cancelled' && item.status !== 'Completed' && item.date >= today;
  }).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

  countEl.textContent = `${filtered.length} ${portalApptFilter}`;

  if (!filtered.length) {
    container.innerHTML = `<div class="portal-empty"><span aria-hidden="true">▦</span><strong>No ${portalApptFilter} appointments</strong><p>Book an open specialist slot anytime using the button above.</p></div>`;
    return;
  }

  container.innerHTML = filtered.map(appt => {
    const st = String(appt.status || 'Confirmed');
    const cls = st === 'Confirmed' || st === 'Completed' ? 'confirmed'
      : st === 'In Queue' || st === 'Consulting' ? 'queue'
      : st === 'Cancelled' ? 'cancelled' : 'pending';
    const prettyDate = new Date(`${appt.date}T12:00:00`).toLocaleDateString(undefined, {
      month: 'short', day: 'numeric', year: 'numeric'
    });
    const canModify = portalApptFilter === 'upcoming' && st !== 'Cancelled' && st !== 'Completed';

    return `
      <article class="portal-appointment-row">
        <div>
          <strong>${escapePortal(appt.type || 'Consultation')} · ${escapePortal(appt.doctor || '')}</strong>
          <small>${escapePortal(prettyDate)} · ${escapePortal(appt.time || '')}${appt.notes ? ` · ${escapePortal(appt.notes)}` : ''}</small>
        </div>
        <div class="portal-row-actions">
          <span class="status ${cls}">${escapePortal(st)}</span>
          ${canModify ? `<button type="button" class="row-action-btn" data-resched-id="${escapePortal(appt.id)}">Reschedule</button>` : ''}
          ${canModify ? `<button type="button" class="row-action-btn danger" data-cancel-id="${escapePortal(appt.id)}">Cancel</button>` : ''}
        </div>
      </article>
    `;
  }).join('');

  container.querySelectorAll('[data-resched-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = appApi().getAppointments().find(a => String(a.id) === String(btn.dataset.reschedId));
      if (target) appApi().openModal({ rescheduleAppointment: target });
    });
  });

  container.querySelectorAll('[data-cancel-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      appApi().updateAppointmentStatus(btn.dataset.cancelId, 'Cancelled');
    });
  });
}

function escapePortal(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
}

async function showPatientPortal(user) {
  window.clearInterval(resendOtpTimer);
  window.clinovaActivePatient = user;
  window.dispatchEvent(new CustomEvent('clinova:patient-updated', { detail: user }));

  document.getElementById('patientName').textContent = user.name || 'Patient';
  document.getElementById('patientEmail').textContent = user.email || '';
  document.getElementById('patientPhoneDisplay').textContent = user.phone
    ? `Phone: ${user.phone}`
    : 'No phone number added yet — click Edit profile to add one';
  document.getElementById('patientVerifiedBadge').textContent = user.emailVerified ? 'Email verified' : 'Account active';

  siteHeader.hidden = true;
  landingPage.hidden = true;
  landingFooter.hidden = true;
  authShell.hidden = true;
  adminApp.hidden = true;
  patientPortal.hidden = false;

  await syncPatientAppointmentsFromCloud(user);
  renderPatientPortalAppointments(user);

  if (pendingBookingIntent) {
    const intent = pendingBookingIntent;
    pendingBookingIntent = null;
    appApi().openModal(intent);
  }
}

/* Auth Form Handlers */
document.querySelectorAll('.auth-tab').forEach(tab => {
  tab.addEventListener('click', () => setAuthMode(tab.dataset.authMode));
});

loginForm?.addEventListener('submit', async event => {
  event.preventDefault();
  if (!loginForm.reportValidity()) return;
  showFeedback('');
  const btn = document.getElementById('loginSubmitBtn');
  setButtonBusy(btn, true, 'Signing in…');

  try {
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    const result = await appApi().requestApi('/auth/login', {
      body: { email, password },
      token: ''
    });
    sessionStorage.setItem('clinovaAuthToken', result.token);
    appApi().showToast(`Welcome back, ${result.user.name}!`, 'success');
    await showPatientPortal(result.user);
  } catch (err) {
    if (err.code === 'EMAIL_NOT_CONFIRMED') {
      pendingVerifyEmail = document.getElementById('loginEmail').value.trim();
      document.getElementById('pendingVerifyEmail').textContent = pendingVerifyEmail;
      verifyPendingBox.hidden = false;
    }
    showFeedback(err.message);
  } finally {
    setButtonBusy(btn, false);
  }
});

registerForm?.addEventListener('submit', async event => {
  event.preventDefault();
  if (!registerForm.reportValidity()) return;
  showFeedback('');
  const btn = document.getElementById('registerSubmitBtn');
  setButtonBusy(btn, true, 'Creating account…');

  try {
    const fullName = document.getElementById('registerName').value.trim();
    const email = document.getElementById('registerEmail').value.trim();
    const phone = document.getElementById('registerPhone').value.trim();
    const password = document.getElementById('registerPassword').value;

    const result = await appApi().requestApi('/auth/register', {
      body: { fullName, email, phone, password },
      token: ''
    });

    if (result.needsEmailVerification) {
      pendingVerifyEmail = email;
      document.getElementById('pendingVerifyEmail').textContent = email;
      registerForm.hidden = true;
      verifyPendingBox.hidden = false;
      showFeedback(result.message, true);
      appApi().showToast('Verification email sent! Check your inbox.', 'success');
      return;
    }

    sessionStorage.setItem('clinovaAuthToken', result.token);
    appApi().showToast('Patient account created!', 'success');
    await showPatientPortal(result.user);
  } catch (err) {
    showFeedback(err.message);
  } finally {
    setButtonBusy(btn, false);
  }
});

function startEmailOtpCooldown() {
  const resendBtn = document.getElementById('resendEmailOtpBtn');
  if (!resendBtn) return;
  let seconds = 30;
  resendBtn.disabled = true;
  resendBtn.textContent = `Resend in ${seconds}s`;
  window.clearInterval(resendOtpTimer);
  resendOtpTimer = window.setInterval(() => {
    seconds -= 1;
    if (seconds <= 0) {
      window.clearInterval(resendOtpTimer);
      resendBtn.disabled = false;
      resendBtn.textContent = 'Resend code';
      return;
    }
    resendBtn.textContent = `Resend in ${seconds}s`;
  }, 1000);
}

async function sendEmailOtpCode(triggerBtn) {
  const email = document.getElementById('otpEmail').value.trim();
  const fullName = document.getElementById('otpFullName').value.trim();
  if (!email) {
    showFeedback('Enter a valid email address.');
    return;
  }
  showFeedback('');
  setButtonBusy(triggerBtn, true, 'Sending code…');
  try {
    const res = await appApi().requestApi('/auth/email-otp', {
      body: { email, fullName },
      token: ''
    });
    pendingEmailOtpTarget = email;
    document.getElementById('otpEmailTarget').textContent = email;
    emailOtpRequestForm.hidden = true;
    emailOtpVerifyForm.hidden = false;
    document.getElementById('emailOtpCode').focus();
    showFeedback(res.message, true);
    startEmailOtpCooldown();
  } catch (err) {
    showFeedback(err.message);
  } finally {
    setButtonBusy(triggerBtn, false);
  }
}

emailOtpRequestForm?.addEventListener('submit', event => {
  event.preventDefault();
  if (emailOtpRequestForm.reportValidity()) {
    sendEmailOtpCode(document.getElementById('sendEmailOtpBtn'));
  }
});

emailOtpVerifyForm?.addEventListener('submit', async event => {
  event.preventDefault();
  if (!emailOtpVerifyForm.reportValidity()) return;
  const btn = document.getElementById('verifyEmailOtpBtn');
  showFeedback('');
  setButtonBusy(btn, true, 'Verifying…');
  try {
    const otp = document.getElementById('emailOtpCode').value.trim();
    const res = await appApi().requestApi('/auth/verify-email-otp', {
      body: { email: pendingEmailOtpTarget, otp },
      token: ''
    });
    sessionStorage.setItem('clinovaAuthToken', res.token);
    appApi().showToast('Email verified and signed in!', 'success');
    await showPatientPortal(res.user);
  } catch (err) {
    showFeedback(err.message);
  } finally {
    setButtonBusy(btn, false);
  }
});

document.getElementById('changeOtpEmailBtn')?.addEventListener('click', () => {
  window.clearInterval(resendOtpTimer);
  emailOtpVerifyForm.hidden = true;
  emailOtpRequestForm.hidden = false;
  document.getElementById('emailOtpCode').value = '';
  showFeedback('');
});

document.getElementById('resendEmailOtpBtn')?.addEventListener('click', () => {
  sendEmailOtpCode(document.getElementById('resendEmailOtpBtn'));
});

document.getElementById('resendConfirmationBtn')?.addEventListener('click', async () => {
  if (!pendingVerifyEmail) return;
  const btn = document.getElementById('resendConfirmationBtn');
  setButtonBusy(btn, true, 'Resending…');
  try {
    const res = await appApi().requestApi('/auth/resend-verification', {
      body: { email: pendingVerifyEmail },
      token: ''
    });
    showFeedback(res.message, true);
  } catch (err) {
    showFeedback(err.message);
  } finally {
    setButtonBusy(btn, false);
  }
});

document.getElementById('goToSignInBtn')?.addEventListener('click', () => {
  setAuthMode('login');
  if (pendingVerifyEmail) document.getElementById('loginEmail').value = pendingVerifyEmail;
});

document.getElementById('forgotPasswordBtn')?.addEventListener('click', async () => {
  const email = document.getElementById('loginEmail').value.trim();
  if (!email) {
    showFeedback('Enter your email address above first, then click Forgot password.');
    document.getElementById('loginEmail').focus();
    return;
  }
  try {
    const res = await appApi().requestApi('/auth/reset-password', { body: { email }, token: '' });
    showFeedback(res.message, true);
  } catch (err) {
    showFeedback(err.message);
  }
});

document.getElementById('continueGuestDemoBtn')?.addEventListener('click', () => {
  const intent = pendingBookingIntent || {};
  pendingBookingIntent = null;
  showLandingPage('home');
  appApi().openModal({ ...intent, allowGuest: true });
});

/* Patient Portal Actions */
document.getElementById('logoutButton')?.addEventListener('click', () => {
  sessionStorage.removeItem('clinovaAuthToken');
  window.clinovaActivePatient = null;
  window.dispatchEvent(new CustomEvent('clinova:patient-signed-out'));
  appApi().showToast('Signed out cleanly.', 'info');
  showLandingPage('home');
});

document.getElementById('patientBookAppointment')?.addEventListener('click', () => {
  appApi().openModal();
});

document.querySelectorAll('#portalApptTabs .portal-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    portalApptFilter = tab.dataset.apptFilter;
    document.querySelectorAll('#portalApptTabs .portal-tab').forEach(t => t.classList.toggle('is-active', t === tab));
    renderPatientPortalAppointments(window.clinovaActivePatient);
  });
});

document.getElementById('toggleEditProfileBtn')?.addEventListener('click', () => {
  const editor = document.getElementById('profileEditorForm');
  const user = window.clinovaActivePatient || {};
  document.getElementById('editProfileName').value = user.name === 'Patient' ? '' : (user.name || '');
  document.getElementById('editProfilePhone').value = user.phone || '';
  editor.hidden = !editor.hidden;
});

document.getElementById('cancelEditProfileBtn')?.addEventListener('click', () => {
  document.getElementById('profileEditorForm').hidden = true;
});

document.getElementById('profileEditorForm')?.addEventListener('submit', async event => {
  event.preventDefault();
  const fullName = document.getElementById('editProfileName').value.trim();
  const phone = document.getElementById('editProfilePhone').value.trim();
  const btn = document.getElementById('saveProfileBtn');
  setButtonBusy(btn, true, 'Saving…');
  try {
    const res = await appApi().requestApi('/auth/profile', {
      method: 'PATCH',
      body: { fullName, phone }
    });
    document.getElementById('profileEditorForm').hidden = true;
    appApi().showToast('Profile updated!', 'success');
    await showPatientPortal(res.user);
  } catch (err) {
    appApi().showToast(err.message, 'error');
  } finally {
    setButtonBusy(btn, false);
  }
});

document.getElementById('portalBrowseDoctorsBtn')?.addEventListener('click', () => {
  const docs = appApi().getDoctors();
  const html = docs.map(d => `
    <div class="info-record-card" style="display:flex;justify-content:space-between;align-items:center;gap:12px">
      <div>
        <strong>${escapePortal(d.name)}</strong><br>
        <small style="color:var(--muted)">${escapePortal(d.specialty)} · ${escapePortal(d.workingHours)} · ₹${escapePortal(d.consultationFee)}</small>
      </div>
      <button type="button" class="add-btn" data-pick-doc="${escapePortal(d.name)}">Book</button>
    </div>
  `).join('');
  appApi().openInfoModal('Choose a Specialist', html, '<button type="button" class="cancel" onclick="closeInfoModal()">Close</button>');
  document.querySelectorAll('[data-pick-doc]').forEach(btn => {
    btn.addEventListener('click', () => {
      appApi().closeInfoModal();
      appApi().openModal({ doctor: btn.dataset.pickDoc });
    });
  });
});

document.getElementById('portalViewRecordsBtn')?.addEventListener('click', async () => {
  let records = appApi().getRecords();
  if (window.clinovaSupabaseConfigured && sessionStorage.getItem('clinovaAuthToken')) {
    try {
      const res = await appApi().requestApi('/records');
      if (Array.isArray(res.records) && res.records.length) records = res.records;
    } catch {
      // Fall back quietly
    }
  }

  const html = records.length
    ? records.map(r => `
      <div class="info-record-card">
        <strong>${escapePortal(r.record_code)} · ${escapePortal(r.department)}</strong>
        <small style="display:block;color:var(--muted);margin:4px 0 8px">${escapePortal(r.visit_date)} · ${escapePortal(r.doctor_name)}</small>
        <p style="margin:0 0 6px">${escapePortal(r.summary || '')}</p>
        ${r.prescription ? `<p style="margin:0;color:var(--teal-dark)"><strong>Rx:</strong> ${escapePortal(r.prescription)}</p>` : ''}
      </div>
    `).join('')
    : '<p>No medical records linked to your account yet.</p>';

  appApi().openInfoModal('Your Visit Summaries & Records', html);
});

/* Global Navigation & Cross-Module Events */
document.querySelectorAll('[data-open-login]').forEach(link => {
  link.addEventListener('click', event => {
    event.preventDefault();
    const mode = link.dataset.openLogin || 'login';
    showAuthScreen(mode);
  });
});

document.querySelectorAll('[data-return-home]').forEach(link => {
  link.addEventListener('click', event => {
    event.preventDefault();
    const target = (event.currentTarget.getAttribute('href') || '#home').slice(1);
    showLandingPage(target);
  });
});

document.querySelectorAll('[data-open-staff]').forEach(link => {
  link.addEventListener('click', event => {
    event.preventDefault();
    showStaffDashboard();
  });
});

document.getElementById('siteMenuToggle')?.addEventListener('click', event => {
  const menu = document.getElementById('siteNavLinks');
  const isOpen = menu.classList.toggle('is-open');
  event.currentTarget.setAttribute('aria-expanded', String(isOpen));
});

document.getElementById('siteNavLinks')?.addEventListener('click', event => {
  if (event.target.closest('a') && !event.target.closest('[data-open-login]')) closeSiteMenu();
});

window.addEventListener('clinova:appointments-updated', () => {
  if (window.clinovaActivePatient) renderPatientPortalAppointments(window.clinovaActivePatient);
});

window.addEventListener('clinova:open-auth', event => {
  showAuthScreen(event.detail?.mode || 'login');
});

window.addEventListener('clinova:require-auth-for-booking', event => {
  showAuthScreen('register', event.detail || {});
  showFeedback('Create an account or sign in to save this booking to Supabase—or preview without signing in below.', true);
});

window.addEventListener('clinova:health-checked', () => {
  updateSupabaseBanner();
});

async function restoreSession() {
  const token = sessionStorage.getItem('clinovaAuthToken');
  if (!token) return false;
  try {
    const result = await appApi().requestApi('/auth/me', { token });
    await showPatientPortal(result.user);
    return true;
  } catch {
    sessionStorage.removeItem('clinovaAuthToken');
    window.dispatchEvent(new CustomEvent('clinova:patient-signed-out'));
    return false;
  }
}

restoreSession();
