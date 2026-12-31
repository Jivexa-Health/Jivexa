import { UserRole, User } from '../context/AuthContext';

export const getBackendUrl = (): string => {
  const isLocalDev =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname === '0.0.0.0');

  // Priority 1: Configured environment variables (VITE_API_BASE_URL, VITE_BACKEND_URL, VITE_API_URL)
  const envUrl =
    import.meta.env.VITE_API_BASE_URL ||
    import.meta.env.VITE_BACKEND_URL ||
    import.meta.env.VITE_API_URL;

  if (envUrl) {
    const cleanUrl = envUrl.replace(/\/$/, '');
    const isEnvLocalhost =
      cleanUrl.includes('localhost') ||
      cleanUrl.includes('127.0.0.1') ||
      cleanUrl.includes('0.0.0.0');

    // In production environments (Vercel, custom domains, etc.), ignore bundled localhost URLs
    if (!isLocalDev && isEnvLocalhost) {
      return 'https://jivexa-main.onrender.com';
    }
    return cleanUrl;
  }

  // Priority 2: Developer override via localStorage
  if (typeof localStorage !== 'undefined' && localStorage.getItem('jivexa_backend_url')) {
    const localStored = localStorage.getItem('jivexa_backend_url')!.replace(/\/$/, '');
    const isStoredLocalhost =
      localStored.includes('localhost') ||
      localStored.includes('127.0.0.1') ||
      localStored.includes('0.0.0.0');

    if (isLocalDev || !isStoredLocalhost) {
      return localStored;
    }
  }

  // Priority 3: Environment default
  if (isLocalDev) {
    return 'http://localhost:4000';
  }
  return 'https://jivexa-main.onrender.com';
};

/**
 * Returns prioritized backend URLs for fallback connectivity.
 * Guarantees localhost URLs are never attempted in production environments.
 */
export const getBackendUrls = (): string[] => {
  const isLocalDev =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname === '0.0.0.0');

  const urls: string[] = [];
  const primaryUrl = getBackendUrl();
  if (primaryUrl && !urls.includes(primaryUrl)) {
    urls.push(primaryUrl);
  }

  if (typeof localStorage !== 'undefined' && localStorage.getItem('jivexa_backend_url')) {
    const local = localStorage.getItem('jivexa_backend_url')!.replace(/\/$/, '');
    const isStoredLocal =
      local.includes('localhost') || local.includes('127.0.0.1') || local.includes('0.0.0.0');
    if (isLocalDev || !isStoredLocal) {
      if (!urls.includes(local)) urls.push(local);
    }
  }

  const defaults = isLocalDev
    ? ['http://127.0.0.1:4000', 'http://localhost:4000', '']
    : ['https://jivexa-main.onrender.com'];

  for (const d of defaults) {
    if (!urls.includes(d)) {
      urls.push(d);
    }
  }

  return urls;
};

const AUTH_REQUEST_TIMEOUT_MS = 25000;

const isStructuredBackendError = (data: any): boolean =>
  Boolean(data && typeof data === 'object' && typeof data.code === 'string' && data.code.trim().length > 0);

// Safe JSON parser to handle non-JSON responses
const safeFetchJson = async (url: string, options: RequestInit): Promise<{ ok: boolean; status: number; data: any }> => {
  const controller = !options.signal && typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? window.setTimeout(() => controller.abort(), AUTH_REQUEST_TIMEOUT_MS) : null;
  try {
    const res = await fetch(url, {
      ...options,
      ...(controller ? { signal: controller.signal } : {})
    });
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await res.json();
      return { ok: res.ok, status: res.status, data };
    }
    const textData = await res.text().catch(() => '');
    let parsed: any = null;
    try {
      parsed = JSON.parse(textData);
    } catch {}
    if (parsed && typeof parsed === 'object') {
      return { ok: res.ok, status: res.status, data: parsed };
    }
    const cleanError = textData && textData.length < 300 ? textData : `Server responded with HTTP ${res.status}`;
    return { ok: false, status: res.status, data: { error: cleanError } };
  } catch (e: any) {
    const msg =
      e?.name === 'AbortError'
        ? 'Authentication server request timed out.'
        : e?.message || 'Network connection failed';
    return { ok: false, status: 0, data: { error: msg } };
  } finally {
    if (timeoutId !== null) {
      window.clearTimeout(timeoutId);
    }
  }
};

/**
 * Resilient multi-endpoint fetch that falls back to alternate candidate URLs
 * if a network failure (status 0 / Failed to fetch) or unstructured gateway error occurs.
 */
export const safeFetchWithFallback = async (
  path: string,
  options: RequestInit
): Promise<{ ok: boolean; status: number; data: any; usedUrl: string }> => {
  const candidateUrls = getBackendUrls();
  let lastResult: { ok: boolean; status: number; data: any; usedUrl: string } = {
    ok: false,
    status: 0,
    data: { error: 'Network connection failed' },
    usedUrl: candidateUrls[0] || ''
  };

  for (const baseUrl of candidateUrls) {
    const cleanBase = baseUrl ? baseUrl.replace(/\/$/, '') : '';
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const fullUrl = cleanBase ? `${cleanBase}${cleanPath}` : cleanPath;

    const res = await safeFetchJson(fullUrl, options);
    lastResult = { ...res, usedUrl: baseUrl };

    const isBackendStructured = isStructuredBackendError(res.data);
    const isProxyOffline503 =
      res.status === 503 &&
      typeof res.data?.error === 'string' &&
      res.data.error.toLowerCase().includes('offline or unreachable');
    const isRenderCold503 =
      res.status === 503 &&
      baseUrl.includes('onrender.com') &&
      typeof res.data?.error === 'string' &&
      !isBackendStructured;
    const isUnstructuredGatewayError =
      !isBackendStructured && (res.status === 502 || res.status === 504 || isProxyOffline503 || isRenderCold503);

    if (res.status > 0 && !isUnstructuredGatewayError) {
      return lastResult;
    }

    // Brief single retry for idempotent GET requests when backend/Render is waking from sleep
    if ((options.method || 'GET').toUpperCase() === 'GET' && (res.status === 0 || isUnstructuredGatewayError)) {
      await new Promise((resolve) => setTimeout(resolve, 900));
      const retryRes = await safeFetchJson(fullUrl, options);
      lastResult = { ...retryRes, usedUrl: baseUrl };
      const retryStructured = isStructuredBackendError(retryRes.data);
      if (retryRes.status > 0 && (retryStructured || (retryRes.status !== 502 && retryRes.status !== 504))) {
        return lastResult;
      }
    }
  }

  if (
    lastResult.status === 0 ||
    (!isStructuredBackendError(lastResult.data) &&
      (lastResult.status === 502 || lastResult.status === 503 || lastResult.status === 504))
  ) {
    lastResult = {
      ok: false,
      status: lastResult.status || 0,
      data: {
        error: `Could not connect to authentication server (${getBackendUrl()}). Please ensure backend is running.`,
        message: `Could not connect to authentication server (${getBackendUrl()}). Please ensure backend is running.`
      },
      usedUrl: getBackendUrl()
    };
  }

  return lastResult;
};

export interface NodeAuthResponse {
  success: boolean;
  message?: string;
  token?: string;
  user?: User;
  error?: string;
  code?: string;
  verified?: boolean;
  preRegistration?: boolean;
  verificationToken?: string;
  previewUrl?: string;
  requireOtp?: boolean;
  requireEmailConfirmation?: boolean;
  otpPurpose?: string;
  expiresInSeconds?: number;
  cooldownSeconds?: number;
  retryAfterSeconds?: number;
  attemptsRemaining?: number;
  maskedEmail?: string;
  email?: string;
  role?: UserRole;
  accountStatus?: string;
  unauthenticated?: boolean;
}

export const isJwtExpired = (token: string | null | undefined): boolean => {
  if (!token || typeof token !== 'string') return true;
  const parts = token.split('.');
  if (parts.length !== 3) return false; // Allow opaque non-JWT tokens in tests if ever used
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
};

export const getStoredAuthHeaders = (): Record<string, string> => {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('jivexa_node_jwt_token') : null;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
};

export const nodeAuthResendVerification = async (email: string): Promise<NodeAuthResponse> => {
  try {
    const res = await safeFetchWithFallback('/api/auth/resend-verification', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    if (!res.ok) {
      return {
        success: false,
        error: res.data?.message || res.data?.error || 'Failed to resend verification email'
      };
    }
    return {
      success: true,
      message: res.data?.message || 'Verification email resent successfully.',
      maskedEmail: res.data?.maskedEmail
    };
  } catch (err: any) {
    return { success: false, error: 'Could not send verification email. Network error.' };
  }
};

export const nodeAuthSignup = async (
  name: string,
  email: string,
  password: string,
  role: UserRole,
  extraFields?: Record<string, any>
): Promise<NodeAuthResponse> => {
  try {
    const endpoint =
      role === 'DOCTOR'
        ? '/api/auth/register/doctor'
        : role === 'PATIENT'
          ? '/api/auth/register/patient'
          : '/api/auth/signup';
    const bodyObj = { name, email, password, role, ...extraFields };
    const options: RequestInit = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(bodyObj)
    };

    const res = await safeFetchWithFallback(endpoint, options);

    if (!res.ok) {
      const errMsg = res.data?.message || res.data?.error || 'Registration failed on server.';
      if (!isStructuredBackendError(res.data) && (res.status === 0 || res.status === 502 || res.status === 504 || errMsg.toLowerCase().includes('failed to fetch'))) {
        return {
          success: false,
          error: `Could not connect to authentication server (${res.usedUrl || getBackendUrl()}). Please ensure backend is running.`
        };
      }
      return {
        success: false,
        code: res.data?.code,
        error: errMsg,
        requireEmailConfirmation: res.data?.requireEmailConfirmation,
        requireOtp: res.data?.requireOtp,
        otpPurpose: res.data?.otpPurpose,
        expiresInSeconds: res.data?.expiresInSeconds,
        cooldownSeconds: res.data?.cooldownSeconds,
        retryAfterSeconds: res.data?.retryAfterSeconds,
        email: res.data?.email || email,
        maskedEmail: res.data?.maskedEmail,
        previewUrl: res.data?.previewUrl
      };
    }

    const requiresOtp = Boolean(res.data?.requireOtp || res.data?.requireEmailConfirmation);
    if (!requiresOtp && res.data?.token) {
      localStorage.setItem('jivexa_node_jwt_token', res.data.token);
    }

    return {
      success: true,
      requireEmailConfirmation: requiresOtp,
      requireOtp: requiresOtp,
      otpPurpose: res.data?.otpPurpose,
      expiresInSeconds: res.data?.expiresInSeconds,
      cooldownSeconds: res.data?.cooldownSeconds,
      retryAfterSeconds: res.data?.retryAfterSeconds,
      maskedEmail: res.data?.maskedEmail,
      email: res.data?.email || email,
      message: res.data?.message || 'User created successfully',
      token: requiresOtp ? undefined : res.data?.token,
      user: requiresOtp ? undefined : res.data?.user,
      previewUrl: res.data?.previewUrl
    };
  } catch (err: any) {
    console.error('[Node Auth Service] Signup connection error:', err.message);
    return {
      success: false,
      error: `Could not connect to authentication server (${getBackendUrl()}). Please ensure backend is running.`
    };
  }
};

export const nodeAuthLogin = async (
  email: string,
  password: string,
  role?: UserRole
): Promise<NodeAuthResponse> => {
  try {
    const endpoint = '/api/auth/login';
    const options: RequestInit = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, password, ...(role ? { role } : {}) })
    };

    const res = await safeFetchWithFallback(endpoint, options);

    if (!res.ok || res.data?.requireOtp) {
      const errMsg = res.data?.message || res.data?.error || 'Invalid credentials.';
      if (!isStructuredBackendError(res.data) && (res.status === 0 || res.status === 502 || res.status === 504 || errMsg.toLowerCase().includes('failed to fetch'))) {
        return {
          success: false,
          error: `Could not connect to authentication server (${res.usedUrl || getBackendUrl()}). Please ensure backend is running.`
        };
      }
      return {
        success: false,
        code: res.data?.code,
        error: errMsg,
        message: res.data?.message,
        requireEmailConfirmation: Boolean(res.data?.requireEmailConfirmation || res.data?.requireOtp),
        requireOtp: Boolean(res.data?.requireOtp),
        otpPurpose: res.data?.otpPurpose,
        expiresInSeconds: res.data?.expiresInSeconds,
        cooldownSeconds: res.data?.cooldownSeconds,
        retryAfterSeconds: res.data?.retryAfterSeconds,
        email: res.data?.email || email,
        maskedEmail: res.data?.maskedEmail,
        previewUrl: res.data?.previewUrl
      };
    }

    if (res.data.token) {
      localStorage.setItem('jivexa_node_jwt_token', res.data.token);
    }

    return {
      success: true,
      message: res.data.message || 'Logged in successfully',
      token: res.data.token,
      user: res.data.user
    };
  } catch (err: any) {
    console.error('[Node Auth Service] Login connection error:', err.message);
    return {
      success: false,
      error: `Could not connect to authentication server (${getBackendUrl()}). Please ensure backend is running.`
    };
  }
};

export const nodeAuthLogout = async (): Promise<NodeAuthResponse> => {
  const headers = getStoredAuthHeaders();
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem('jivexa_node_jwt_token');
    localStorage.removeItem('jivexa_session_user');
  }
  try {
    await safeFetchWithFallback('/api/auth/logout', {
      method: 'POST',
      headers,
      credentials: 'include',
      keepalive: true
    }).catch(() => {});

    return { success: true, message: 'Logged out successfully' };
  } catch (err: any) {
    return { success: true };
  }
};

export const nodeAuthGetMe = async (): Promise<NodeAuthResponse> => {
  try {
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('jivexa_node_jwt_token') : null;
    if (!token || isJwtExpired(token)) {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('jivexa_node_jwt_token');
        localStorage.removeItem('jivexa_session_user');
      }
      return { success: false, unauthenticated: true };
    }

    const res = await safeFetchWithFallback('/api/auth/me', {
      method: 'GET',
      headers: getStoredAuthHeaders(),
      credentials: 'include',
      cache: 'no-store'
    });

    if (!res.ok) {
      if (res.status === 401 || res.status === 403 || res.status === 404) {
        localStorage.removeItem('jivexa_node_jwt_token');
        localStorage.removeItem('jivexa_session_user');
      }
      return { success: false, error: 'Session expired' };
    }

    return {
      success: true,
      user: res.data?.user
    };
  } catch (err: any) {
    return { success: false, error: 'Backend session lookup skipped' };
  }
};

export const nodeAuthUpdateProfile = async (payload: Record<string, any>): Promise<NodeAuthResponse> => {
  try {
    const res = await safeFetchWithFallback('/api/auth/profile', {
      method: 'PUT',
      headers: getStoredAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      return { success: false, error: res.data?.error || res.data?.message || 'Failed to update profile' };
    }
    return {
      success: true,
      message: res.data?.message || 'Profile updated',
      user: res.data?.user
    };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error updating profile' };
  }
};

export const nodeAuthChangePassword = async (currentPassword: string, newPassword: string): Promise<{ success: boolean; message?: string; error?: string }> => {
  try {
    const res = await safeFetchWithFallback('/api/auth/change-password', {
      method: 'PUT',
      headers: getStoredAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ currentPassword, newPassword })
    });
    if (!res.ok) {
      return { success: false, error: res.data?.error || res.data?.message || 'Failed to change password' };
    }
    return { success: true, message: res.data?.message || 'Password updated successfully' };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error changing password' };
  }
};

export const nodeAuthGetAuditLogs = async (): Promise<{ success: boolean; logs?: any[]; error?: string }> => {
  try {
    const res = await safeFetchWithFallback('/api/auth/audit-logs', {
      method: 'GET',
      headers: getStoredAuthHeaders(),
      credentials: 'include'
    });
    if (!res.ok) {
      return { success: false, error: res.data?.error || 'Failed to load audit logs' };
    }
    return { success: true, logs: res.data?.logs || [] };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error loading audit logs' };
  }
};

export const nodeAuthSendOTP = async (
  email: string,
  purpose: string = 'signup_verification',
  extra?: { preSignup?: boolean; name?: string }
): Promise<NodeAuthResponse> => {
  try {
    const res = await safeFetchWithFallback('/api/auth/send-otp', {
      method: 'POST',
      headers: getStoredAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ email, purpose, ...(extra || {}) })
    });

    if (!res.ok) {
      return {
        success: false,
        code: res.data?.code,
        retryAfterSeconds: res.data?.retryAfterSeconds,
        cooldownSeconds: res.data?.cooldownSeconds,
        maskedEmail: res.data?.maskedEmail,
        error: res.data?.message || res.data?.error || 'Failed to send OTP'
      };
    }

    return {
      success: true,
      preRegistration: Boolean(res.data?.preRegistration),
      message: res.data?.message,
      otpPurpose: res.data?.otpPurpose || purpose,
      email: res.data?.email || email,
      maskedEmail: res.data?.maskedEmail,
      expiresInSeconds: res.data?.expiresInSeconds,
      cooldownSeconds: res.data?.cooldownSeconds,
      previewUrl: res.data?.previewUrl
    };
  } catch (err: any) {
    return {
      success: false,
      error: 'Unable to send verification code right now. Please try again.'
    };
  }
};

export const nodeAuthVerifyOTP = async (
  email: string,
  code: string,
  purpose: string = 'signup_verification'
): Promise<NodeAuthResponse> => {
  try {
    const res = await safeFetchWithFallback('/api/auth/verify-otp', {
      method: 'POST',
      headers: getStoredAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ email, code, purpose })
    });

    if (!res.ok) {
      return {
        success: false,
        code: res.data?.code,
        attemptsRemaining: res.data?.attemptsRemaining,
        error: res.data?.message || res.data?.error || 'OTP verification failed'
      };
    }

    if (res.data?.token && !res.data?.preRegistration) {
      localStorage.setItem('jivexa_node_jwt_token', res.data.token);
    }

    return {
      success: true,
      verified: Boolean(res.data?.verified ?? true),
      preRegistration: Boolean(res.data?.preRegistration),
      verificationToken: res.data?.verificationToken,
      expiresInSeconds: res.data?.expiresInSeconds,
      otpPurpose: res.data?.otpPurpose || purpose,
      email: res.data?.email || email,
      message: res.data?.message,
      token: res.data?.token,
      user: res.data?.user
    };
  } catch (err: any) {
    return {
      success: false,
      error: 'OTP verification failed. Please try again.'
    };
  }
};

export const nodeAuthSubmitVerification = async (payload: Record<string, any>): Promise<NodeAuthResponse> => {
  try {
    const res = await safeFetchWithFallback('/api/auth/submit-verification', {
      method: 'POST',
      headers: getStoredAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      return { success: false, error: res.data?.message || res.data?.error || 'Verification submission failed' };
    }

    return {
      success: true,
      message: res.data?.message,
      accountStatus: res.data?.accountStatus,
      user: res.data?.user
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Verification submission failed. Connection error.'
    };
  }
};

export const nodeAuthUploadProfilePhoto = async (file: File): Promise<{ success: boolean; avatarUrl?: string; error?: string }> => {
  try {
    const base64DataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    });

    const res = await safeFetchWithFallback('/api/auth/profile-photo', {
      method: 'POST',
      headers: getStoredAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({
        image: base64DataUrl,
        mimeType: file.type
      })
    });

    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.data?.error || res.data?.message || 'Profile photo upload failed' };
    }

    return {
      success: true,
      avatarUrl: res.data?.avatarUrl
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Network error uploading profile photo'
    };
  }
};

export const nodeAuthRemoveProfilePhoto = async (): Promise<{ success: boolean; error?: string }> => {
  try {
    const res = await safeFetchWithFallback('/api/auth/profile-photo', {
      method: 'DELETE',
      headers: getStoredAuthHeaders(),
      credentials: 'include'
    });

    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.data?.error || res.data?.message || 'Failed to remove profile photo' };
    }

    return { success: true };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Network error removing profile photo'
    };
  }
};

export const nodeAuthApplyRole = async (payload: Record<string, any>): Promise<NodeAuthResponse> => {
  try {
    const res = await safeFetchWithFallback('/api/auth/roles/apply', {
      method: 'POST',
      headers: getStoredAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.data?.error || res.data?.message || 'Role application failed' };
    }
    return {
      success: true,
      message: res.data?.message,
      user: res.data?.user
    };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error applying for role' };
  }
};

export const nodeAuthSwitchRole = async (targetRole: 'PATIENT' | 'DOCTOR'): Promise<NodeAuthResponse> => {
  try {
    const res = await safeFetchWithFallback('/api/auth/roles/switch', {
      method: 'POST',
      headers: getStoredAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ targetRole })
    });
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.data?.error || res.data?.message || 'Role switch failed' };
    }
    if (res.data?.token) {
      localStorage.setItem('jivexa_node_jwt_token', res.data.token);
    }
    return {
      success: true,
      message: res.data?.message,
      token: res.data?.token,
      user: res.data?.user
    };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error switching role' };
  }
};

export const nodeAuthForgotPassword = async (email: string): Promise<NodeAuthResponse> => {
  try {
    const res = await safeFetchWithFallback('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.data?.error || 'Failed to initiate password reset' };
    }
    return { success: true, message: res.data?.message };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error requesting password reset' };
  }
};

export const nodeAuthResetPassword = async (
  email: string,
  resetToken: string,
  newPassword: string
): Promise<NodeAuthResponse> => {
  try {
    const res = await safeFetchWithFallback('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, resetToken, newPassword })
    });
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.data?.error || 'Password reset failed' };
    }
    return { success: true, message: res.data?.message };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error resetting password' };
  }
};
