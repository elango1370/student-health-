import api from './api';

export const authApi = {
  config: () => api.get('/auth/config'), // public: is Turnstile on, and its site key
  register: (data) => api.post('/auth/register', data),
  // data = { portal: 'student' | 'doctor' | 'admin', email, password, turnstileToken }
  login: (data) => api.post('/auth/login', data),
  me: () => api.get('/auth/me'),
  logout: () => api.post('/auth/logout'),
};

export const studentApi = {
  profile: () => api.get('/students/profile'),
  updateProfile: (data) => api.put('/students/profile', data),
  healthRecord: (studentId) => api.get(`/students/${studentId}/health-record`),
};

export const doctorApi = {
  profile: () => api.get('/doctors/profile'),
  students: () => api.get('/doctors/students'),
  healthRecord: (id) => api.get(`/doctors/students/${id}/health-record`),
  addNote: (id, data) => api.post(`/doctors/students/${id}/medical-notes`, data),
  addHistory: (id, data) => api.post(`/doctors/students/${id}/medical-history`, data),
  addVaccination: (id, data) => api.post(`/doctors/students/${id}/vaccinations`, data),
  updateHealthProfile: (id, data) => api.put(`/doctors/students/${id}/health-profile`, data),
  requestEmergency: (data) => api.post('/doctors/emergency-access', data),
  emergencyGrants: () => api.get('/doctors/emergency-access'),
  emergencyRecord: (id) => api.get(`/doctors/emergency/students/${id}/health-record`),
};

export const adminApi = {
  users: (role) => api.get('/admin/users', { params: role ? { role } : {} }),
  setUserStatus: (id, isActive) => api.patch(`/admin/users/${id}/status`, { isActive }),
  students: () => api.get('/admin/students'),
  doctors: () => api.get('/admin/doctors'),
  createDoctor: (data) => api.post('/admin/doctors', data),
  updateDoctor: (id, data) => api.put(`/admin/doctors/${id}`, data),
  assignments: () => api.get('/admin/assignments'),
  assign: (studentId, doctorId) => api.post('/admin/assignments', { studentId, doctorId }),
  unassign: (studentId) => api.delete(`/admin/assignments/${studentId}`),
  stats: () => api.get('/admin/stats'),
  auditLogs: (params) => api.get('/admin/audit-logs', { params }),
  // security monitoring
  securitySummary: (hours) => api.get('/admin/security/summary', { params: { hours } }),
  securityEvents: (params) => api.get('/admin/security/events', { params }),
  failedLogins: (hours) => api.get('/admin/security/failed-logins', { params: { hours } }),
  securityAlerts: (hours) => api.get('/admin/security/alerts', { params: { hours } }),
  emergencyGrants: (status) => api.get('/admin/emergency-access', { params: status ? { status } : {} }),
  revokeEmergency: (id) => api.post(`/admin/emergency-access/${id}/revoke`),
  // presentation helper (only exists when DEMO_MODE_ENABLED=true on the server)
  demoScenarios: () => api.get('/admin/demo/scenarios'),
  runDemo: (scenario) => api.post('/admin/demo/run', { scenario }),
};

export const appointmentApi = {
  list: () => api.get('/appointments'),
  create: (data) => api.post('/appointments', data),
  setStatus: (id, status) => api.patch(`/appointments/${id}/status`, { status }),
};

export const prescriptionApi = {
  list: () => api.get('/prescriptions'),
  create: (data) => api.post('/prescriptions', data),
};

export const securityApi = {
  posture: () => api.get('/security/posture'),
};
