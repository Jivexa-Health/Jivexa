import { getStoredAuthHeaders, isJwtExpired, safeFetchWithFallback } from './nodeAuthService';

export const ADMIN_TOKEN_STORAGE_KEY = 'jivexa_admin_jwt_token';
export const ADMIN_USER_STORAGE_KEY = 'jivexa_admin_session_user';

export const getAdminAuthHeaders = (): Record<string, string> => {
  const adminToken = typeof localStorage !== 'undefined' ? localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY) : null;
  if (adminToken) {
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`
    };
  }
  return getStoredAuthHeaders();
};

const unwrap = async (path: string, options: RequestInit = {}) => {
  const res = await safeFetchWithFallback(path, {
    ...options,
    headers: {
      ...getAdminAuthHeaders(),
      ...(options.headers || {})
    },
    credentials: 'include'
  });
  return res;
};

export const adminLoginApi = async (email: string, password: string) => {
  const res = await safeFetchWithFallback('/api/admin/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email, password })
  });
  if (res.ok && res.data?.token) {
    localStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, res.data.token);
  }
  return res;
};

export const adminGetMeApi = async () => {
  const adminToken = typeof localStorage !== 'undefined' ? localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY) : null;
  if (!adminToken || isJwtExpired(adminToken)) {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
      localStorage.removeItem(ADMIN_USER_STORAGE_KEY);
    }
    return { ok: false, status: 401, data: { error: 'Not authenticated' }, usedUrl: '' };
  }
  return unwrap('/api/admin/auth/me', { method: 'GET', cache: 'no-store' });
};

export const adminLogoutApi = async () => {
  const headers = getAdminAuthHeaders();
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
    localStorage.removeItem(ADMIN_USER_STORAGE_KEY);
  }
  await safeFetchWithFallback('/api/admin/auth/logout', {
    method: 'POST',
    headers,
    credentials: 'include',
    keepalive: true
  }).catch(() => {});
};

export const getBackendHealthPublicApi = async () =>
  safeFetchWithFallback('/api/health', { method: 'GET', headers: { 'Content-Type': 'application/json' } });

export const getAdminOverviewApi = async () => unwrap('/api/admin/overview', { method: 'GET' });
export const getAdminDashboardStatsApi = async () => unwrap('/api/admin/dashboard/stats', { method: 'GET' });
export const getAdminDatabaseHealthApi = async () => unwrap('/api/admin/health', { method: 'GET' });

export const getAdminUsersApi = async (filters?: { search?: string; role?: string; status?: string; page?: number; limit?: number }) => {
  const params = new URLSearchParams();
  if (filters?.search) params.set('search', filters.search);
  if (filters?.role && filters.role !== 'ALL') params.set('role', filters.role);
  if (filters?.status && filters.status !== 'ALL') params.set('status', filters.status);
  if (filters?.page) params.set('page', String(filters.page));
  if (filters?.limit) params.set('limit', String(filters.limit));
  const q = params.toString() ? `?${params.toString()}` : '';
  return unwrap(`/api/admin/users${q}`, { method: 'GET' });
};

export const getAdminUserDetailApi = async (id: string) =>
  unwrap(`/api/admin/users/${encodeURIComponent(id)}`, { method: 'GET' });

export const manageAdminUserRoleApi = async (
  id: string,
  payload: { action: string; targetRole?: string; reason?: string }
) =>
  unwrap(`/api/admin/users/${encodeURIComponent(id)}/roles`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });

export const deleteAdminUserApi = async (id: string) =>
  unwrap(`/api/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE' });

export const getAdminPatientsApi = async (search = '', status = 'ALL') => {
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (status && status !== 'ALL') params.set('status', status);
  const q = params.toString() ? `?${params.toString()}` : '';
  return unwrap(`/api/admin/patients${q}`, { method: 'GET' });
};

export const getAdminPatientDetailApi = async (id: string) =>
  unwrap(`/api/admin/patients/${encodeURIComponent(id)}`, { method: 'GET' });

export const updateAdminPatientStatusApi = async (id: string, status: 'ACTIVE' | 'SUSPENDED', reason = '') =>
  unwrap(`/api/admin/patients/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, reason })
  });

export const getAdminDoctorsApi = async () => unwrap('/api/admin/doctors', { method: 'GET' });
export const getAdminPendingDoctorsApi = async () => unwrap('/api/admin/doctors/pending', { method: 'GET' });

export const getAdminDoctorDetailApi = async (id: string) =>
  unwrap(`/api/admin/doctors/${encodeURIComponent(id)}`, { method: 'GET' });

export const verifyDoctorAdminApi = async (
  id: string,
  status: 'APPROVED' | 'REJECTED' | 'INFO_REQUESTED' | 'PENDING',
  notes = ''
) =>
  unwrap(`/api/admin/doctors/${encodeURIComponent(id)}/verify`, {
    method: 'PATCH',
    body: JSON.stringify({ status, notes })
  });

export const approveDoctorAdminApi = async (id: string, notes = '') =>
  unwrap(`/api/admin/doctors/${encodeURIComponent(id)}/approve`, {
    method: 'PATCH',
    body: JSON.stringify({ notes })
  });

export const rejectDoctorAdminApi = async (id: string, reason: string) =>
  unwrap(`/api/admin/doctors/${encodeURIComponent(id)}/reject`, {
    method: 'PATCH',
    body: JSON.stringify({ reason })
  });

export const updateDoctorStatusAdminApi = async (id: string, status: 'ACTIVE' | 'SUSPENDED', reason = '') =>
  unwrap(`/api/admin/doctors/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, reason })
  });

export const getAdminAppointmentsApi = async (filters?: { status?: string; date?: string; search?: string }) => {
  const params = new URLSearchParams();
  if (filters?.status && filters.status !== 'ALL') params.set('status', filters.status);
  if (filters?.date) params.set('date', filters.date);
  if (filters?.search) params.set('search', filters.search);
  const q = params.toString() ? `?${params.toString()}` : '';
  return unwrap(`/api/admin/appointments${q}`, { method: 'GET' });
};

export const getAdminAppointmentDetailApi = async (id: string) =>
  unwrap(`/api/admin/appointments/${encodeURIComponent(id)}`, { method: 'GET' });

export const updateAdminAppointmentStatusApi = async (id: string, status: string, extra?: Record<string, any>) =>
  unwrap(`/api/admin/appointments/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, ...(extra || {}) })
  });

export const getAdminHealthRecordsOversightApi = async () =>
  unwrap('/api/admin/health-records-oversight', { method: 'GET' });

export const getAdminReportsMetadataApi = async () => unwrap('/api/admin/reports', { method: 'GET' });

export const getAdminAiMonitoringApi = async () => unwrap('/api/admin/ai-monitoring', { method: 'GET' });

export const getAdminSupportTicketsApi = async (filters?: { status?: string; userRole?: string; search?: string }) => {
  const params = new URLSearchParams();
  if (filters?.status && filters.status !== 'ALL') params.set('status', filters.status);
  if (filters?.userRole && filters.userRole !== 'ALL') params.set('userRole', filters.userRole);
  if (filters?.search) params.set('search', filters.search);
  const q = params.toString() ? `?${params.toString()}` : '';
  return unwrap(`/api/admin/support/tickets${q}`, { method: 'GET' });
};

export const respondAdminSupportTicketApi = async (id: string, status: string, adminResponse: string) =>
  unwrap(`/api/admin/support/tickets/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status, adminResponse })
  });

export const getAdminNotificationsApi = async () => unwrap('/api/admin/notifications', { method: 'GET' });

export const createAdminNotificationApi = async (payload: {
  title: string;
  message: string;
  type: 'ANNOUNCEMENT' | 'MAINTENANCE' | 'VERIFICATION' | 'ALERT';
  targetAudience: 'ALL' | 'PATIENTS' | 'DOCTORS' | 'ADMINS';
}) =>
  unwrap('/api/admin/notifications', {
    method: 'POST',
    body: JSON.stringify(payload)
  });

export const markAdminNotificationReadApi = async (id: string) =>
  unwrap(`/api/admin/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });

export const deleteAdminNotificationApi = async (id: string) =>
  unwrap(`/api/admin/notifications/${encodeURIComponent(id)}`, { method: 'DELETE' });

export const getAdminAnalyticsApi = async () => unwrap('/api/admin/analytics', { method: 'GET' });

export const getAdminSecurityLogsApi = async (category = 'ALL', search = '') => {
  const params = new URLSearchParams();
  if (category && category !== 'ALL') params.set('category', category);
  if (search) params.set('search', search);
  const q = params.toString() ? `?${params.toString()}` : '';
  return unwrap(`/api/admin/security-logs${q}`, { method: 'GET' });
};

export const getAdminRolesApi = async () => unwrap('/api/admin/roles', { method: 'GET' });

export const createSubAdminApi = async (payload: {
  name: string;
  email: string;
  password: string;
  adminRole: string;
}) =>
  unwrap('/api/admin/roles/admins', {
    method: 'POST',
    body: JSON.stringify(payload)
  });

export const updateAdminAccountApi = async (id: string, payload: { adminRole?: string; accountStatus?: string }) =>
  unwrap(`/api/admin/roles/admins/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });

export const getAdminSettingsApi = async () => unwrap('/api/admin/settings', { method: 'GET' });

export const updateAdminSettingsApi = async (payload: Record<string, any>) =>
  unwrap('/api/admin/settings', {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
