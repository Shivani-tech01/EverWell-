export const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

let unauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = typeof fn === 'function' ? fn : null;
}

export function getStoredToken() {
  return localStorage.getItem('everwell_token') || '';
}

export function setStoredToken(token) {
  if (token) localStorage.setItem('everwell_token', token);
  else localStorage.removeItem('everwell_token');
}

export async function apiRequest(path, { method = 'GET', body, isFormData = false } = {}) {
  const token = getStoredToken();
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !isFormData) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token && !path.startsWith('/auth/login') && !path.startsWith('/auth/register')) {
      setStoredToken('');
      unauthorizedHandler?.();
    }
    const detailMsg = Array.isArray(data.details)
      ? data.details.map((d) => `${d.path}: ${d.message}`).join('; ')
      : '';
    const err = new Error(detailMsg || data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.payload = data;
    throw err;
  }
  return data;
}

export const api = {
  health: () => apiRequest('/health'),
  demoAccounts: () => apiRequest('/auth/demo-accounts'),
  login: (payload) => apiRequest('/auth/login', { method: 'POST', body: payload }),
  adminLogin: (payload) => apiRequest('/auth/admin-login', { method: 'POST', body: payload }),
  register: (payload) => apiRequest('/auth/register', { method: 'POST', body: payload }),
  activateAccount: (payload) => apiRequest('/auth/activate', { method: 'POST', body: payload }),
  me: () => apiRequest('/auth/me'),
  updateMe: (payload) => apiRequest('/auth/me', { method: 'PATCH', body: payload }),
  notifications: () => apiRequest('/notifications'),
  markNotificationRead: (id) => apiRequest(`/notifications/${id}/read`, { method: 'PATCH' }),
  signedDocumentUrl: (docId, type = 'medical') => apiRequest(`/documents/${docId}/signed-url?type=${type}`),

  // Patient
  patientDashboard: () => apiRequest('/patient/dashboard'),
  patientAcceptInvite: (invitation_code) =>
    apiRequest('/patient/invitations/accept', { method: 'POST', body: { invitation_code } }),
  patientUpdateTask: (taskId, payload) =>
    apiRequest(`/patient/tasks/${taskId}`, { method: 'PATCH', body: payload }),
  patientHandoverTask: (taskId, payload) =>
    apiRequest(`/patient/tasks/${taskId}/handover`, { method: 'POST', body: payload }),
  patientCreateCheckin: (payload) => apiRequest('/patient/checkins', { method: 'POST', body: payload }),
  patientCreateMeasurement: (payload) => apiRequest('/patient/measurements', { method: 'POST', body: payload }),
  patientAddCaregiver: (payload) => apiRequest('/patient/caregivers', { method: 'POST', body: payload }),
  patientRemoveCaregiver: (id) => apiRequest(`/patient/caregivers/${id}`, { method: 'DELETE' }),
  patientAskAi: (payload) => apiRequest('/patient/ai-assistant', { method: 'POST', body: payload }),

  // Doctor
  doctorDashboard: () => apiRequest('/doctor/dashboard'),
  doctorAcceptInvite: (token) => apiRequest('/doctor/invitations/accept', { method: 'POST', body: { token } }),
  doctorPatientDetail: (patientId) => apiRequest(`/doctor/patients/${patientId}`),
  doctorUploadDischarge: (patientId, formData) =>
    apiRequest(`/doctor/patients/${patientId}/discharge-documents`, {
      method: 'POST',
      body: formData,
      isFormData: true,
    }),
  doctorUpdatePlan: (planId, payload) =>
    apiRequest(`/doctor/recovery-plans/${planId}`, { method: 'PUT', body: payload }),
  doctorApprovePlan: (planId, approval_notes) =>
    apiRequest(`/doctor/recovery-plans/${planId}/approve`, { method: 'POST', body: { approval_notes } }),
  doctorCreateAppointment: (patientId, payload) =>
    apiRequest(`/doctor/patients/${patientId}/appointments`, { method: 'POST', body: payload }),
  doctorUpdateAppointment: (appointmentId, payload) =>
    apiRequest(`/doctor/appointments/${appointmentId}`, { method: 'PATCH', body: payload }),

  // Hospital
  hospitalDashboard: () => apiRequest('/hospital/dashboard'),
  hospitalUpdateProfile: (payload) => apiRequest('/hospital/profile', { method: 'PATCH', body: payload }),
  hospitalRequestEmailOtp: (payload = {}) =>
    apiRequest('/hospital/email-otp/request', { method: 'POST', body: payload }),
  hospitalVerifyEmailOtp: (payload) =>
    apiRequest('/hospital/email-otp/verify', { method: 'POST', body: payload }),
  hospitalVerifyContact: (payload) => apiRequest('/hospital/verify-contact', { method: 'POST', body: payload }),
  hospitalUploadDoc: (formData) =>
    apiRequest('/hospital/documents', { method: 'POST', body: formData, isFormData: true }),
  hospitalCreateDoctor: (payload) =>
    apiRequest('/hospital/doctors', { method: 'POST', body: payload }),
  hospitalCreatePatient: (payload) =>
    apiRequest('/hospital/patients', { method: 'POST', body: payload }),
  hospitalCreateDoctorInvite: (payload) =>
    apiRequest('/hospital/doctor-invitations', { method: 'POST', body: payload }),
  hospitalUpdateAffiliation: (id, payload) =>
    apiRequest(`/hospital/affiliations/${id}`, { method: 'PATCH', body: payload }),
  hospitalCreatePatientInvite: (payload) =>
    apiRequest('/hospital/patient-invitations', { method: 'POST', body: payload }),

  // Superadmin
  superadminOverview: () => apiRequest('/superadmin/overview'),
  superadminDecision: (hospitalId, payload) =>
    apiRequest(`/superadmin/hospitals/${hospitalId}/decision`, { method: 'POST', body: payload }),
  superadminRunOcr: (hospitalId, docId) =>
    apiRequest(`/superadmin/hospitals/${hospitalId}/ocr/${docId}`, { method: 'POST' }),
  superadminAuditLogs: (page = 1, entityType = '') =>
    apiRequest(`/superadmin/audit-logs?page=${page}${entityType ? `&entity_type=${entityType}` : ''}`),
};
