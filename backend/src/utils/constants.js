module.exports = {
  ROLES: ['student', 'doctor', 'admin'],
  BLOOD_GROUPS: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'],
  GENDERS: ['male', 'female', 'other'],
  APPOINTMENT_STATUSES: ['scheduled', 'completed', 'cancelled'],
  HISTORY_STATUSES: ['active', 'resolved', 'chronic'],
  AUDIT_RESULTS: ['SUCCESS', 'FAILURE', 'DENIED', 'ALERT'],
  SEVERITIES: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
  // Actions grouped for the security dashboard filters.
  ACCESS_ACTIONS: ['VIEW_HEALTH_RECORD', 'UPDATE_HEALTH_RECORD', 'VIEW_PRESCRIPTION', 'ADD_PRESCRIPTION', 'VIEW_STUDENT', 'EMERGENCY_ACCESS_USED'],
  AUTH_ACTIONS: ['LOGIN_SUCCESS', 'LOGIN_FAILED', 'LOGOUT', 'REGISTER', 'LOGIN_BLOCKED_DISABLED'],
};
