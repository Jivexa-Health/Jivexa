import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  nodeAuthLogin,
  nodeAuthSignup,
  nodeAuthLogout,
  nodeAuthGetMe,
  nodeAuthSendOTP,
  nodeAuthVerifyOTP,
  nodeAuthSubmitVerification,
  nodeAuthResendVerification,
  nodeAuthUploadProfilePhoto,
  nodeAuthRemoveProfilePhoto,
  nodeAuthUpdateProfile,
  nodeAuthApplyRole,
  nodeAuthSwitchRole,
  nodeAuthForgotPassword,
  nodeAuthResetPassword,
  isJwtExpired
} from '../services/nodeAuthService';
import {
  adminLoginApi,
  adminGetMeApi,
  adminLogoutApi,
  ADMIN_TOKEN_STORAGE_KEY,
  ADMIN_USER_STORAGE_KEY
} from '../services/adminService';

export type UserRole = 'PATIENT' | 'DOCTOR' | 'PHARMACY' | 'ADMIN' | 'AMBULANCE_PARTNER';

export interface User {
  id: string;
  userId?: string;
  email: string;
  normalizedEmail?: string;
  name: string;
  role: UserRole;
  roles?: UserRole[];
  roleStatuses?: Record<string, string>;
  healthId?: string;
  verified: boolean;
  emailVerified?: boolean;
  twoFactorEnabled?: boolean;
  accountStatus?: string;
  onboarded: boolean;
  onboardingStep?: 'PROFILE' | 'AVAILABILITY' | 'SUBMITTED' | 'COMPLETED';
  phone?: string;
  dob?: string;
  gender?: string;
  address?: string;
  age?: number | null;
  doctorVerification?: {
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    nmcRegistrationNumber?: string;
    stateMedicalCouncil?: string;
    verifiedAt?: string | null;
    rejectionReason?: string;
  } | null;
  notificationPreferences?: {
    inApp: boolean;
    email: boolean;
    appointmentReminders: boolean;
  };
  privacySettings?: {
    shareHealthSummaryOnBooking: boolean;
    allowEmergencyLookup: boolean;
    consentLogsEnabled: boolean;
  };
  professionalDetails?: any;
  vehicleDetails?: any;
  licenseDetails?: any;
  adminRole?: string;
  adminPermissions?: string[];
  avatarUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthActionResult {
  success: boolean;
  error?: string;
  code?: string;
  verified?: boolean;
  preRegistration?: boolean;
  verificationToken?: string;
  requireOtp?: boolean;
  requireEmailConfirmation?: boolean;
  otpPurpose?: string;
  expiresInSeconds?: number;
  cooldownSeconds?: number;
  retryAfterSeconds?: number;
  attemptsRemaining?: number;
  email?: string;
  maskedEmail?: string;
  role?: UserRole;
  onboarded?: boolean;
  onboardingStep?: string;
  message?: string;
  previewUrl?: string;
  accountStatus?: string;
}

interface AuthContextType {
  user: User | null;
  role: UserRole | null;
  roles: UserRole[];
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string, role?: UserRole) => Promise<AuthActionResult>;
  adminLogin: (email: string, password: string) => Promise<AuthActionResult>;
  signup: (email: string, name: string, role: UserRole, password?: string, extraFields?: Record<string, any>) => Promise<AuthActionResult>;
  verifyEmail: (code: string, email?: string, purpose?: string) => Promise<AuthActionResult>;
  sendOTP: (email?: string, purpose?: string, extra?: { preSignup?: boolean; name?: string }) => Promise<AuthActionResult>;
  resendVerificationEmail: (email?: string) => Promise<AuthActionResult>;
  submitRoleVerification: (payload: Record<string, any>) => Promise<AuthActionResult>;
  applyForRole: (payload: Record<string, any>) => Promise<AuthActionResult>;
  switchActiveRole: (targetRole: 'PATIENT' | 'DOCTOR') => Promise<AuthActionResult>;
  resetPassword: (email: string) => Promise<{ success: boolean; error?: string; message?: string }>;
  completePasswordReset: (email: string, resetToken: string, newPassword: string) => Promise<{ success: boolean; error?: string; message?: string }>;
  updateOnboarding: (data: Partial<User> & Record<string, any>) => Promise<{ success: boolean; error?: string }>;
  refreshUser: () => Promise<void>;
  uploadProfilePhoto: (file: File) => Promise<{ success: boolean; avatarUrl?: string; error?: string }>;
  removeProfilePhoto: () => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const mapNodeUserToUser = (nodeUser: any): User => ({
  id: nodeUser.id || nodeUser._id || `node_${Date.now()}`,
  userId: nodeUser.userId || nodeUser.id || nodeUser._id,
  email: nodeUser.email,
  normalizedEmail: nodeUser.normalizedEmail || nodeUser.email,
  name: nodeUser.name,
  role: (nodeUser.role || 'PATIENT') as UserRole,
  roles: Array.isArray(nodeUser.roles) && nodeUser.roles.length > 0 ? nodeUser.roles : [(nodeUser.role || 'PATIENT') as UserRole],
  roleStatuses: nodeUser.roleStatuses || undefined,
  healthId: nodeUser.healthId || nodeUser.health_id,
  verified: Boolean(nodeUser.emailVerified || nodeUser.verified),
  emailVerified: Boolean(nodeUser.emailVerified),
  twoFactorEnabled: Boolean(nodeUser.twoFactorEnabled),
  accountStatus: nodeUser.accountStatus || 'ACTIVE',
  onboarded: nodeUser.onboarded !== undefined ? Boolean(nodeUser.onboarded) : true,
  onboardingStep: nodeUser.onboardingStep || undefined,
  phone: nodeUser.phone || '',
  dob: nodeUser.dob || '',
  gender: nodeUser.gender || '',
  address: nodeUser.address || '',
  age: nodeUser.age ?? null,
  doctorVerification: nodeUser.doctorVerification || null,
  notificationPreferences: nodeUser.notificationPreferences || { inApp: true, email: true, appointmentReminders: true },
  privacySettings: nodeUser.privacySettings || { shareHealthSummaryOnBooking: false, allowEmergencyLookup: true, consentLogsEnabled: true },
  professionalDetails: nodeUser.professionalDetails,
  vehicleDetails: nodeUser.vehicleDetails,
  licenseDetails: nodeUser.licenseDetails,
  adminRole: nodeUser.adminRole,
  adminPermissions: nodeUser.adminPermissions,
  avatarUrl: nodeUser.avatarUrl || nodeUser.professionalDetails?.avatarUrl || nodeUser.usage?.avatarUrl || '',
  createdAt: nodeUser.createdAt || nodeUser.created_at,
  updatedAt: nodeUser.updatedAt || nodeUser.updated_at
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const isInitializingRef = useRef(false);

  useEffect(() => {
    if (isInitializingRef.current) return;
    isInitializingRef.current = true;

    const initializeAuth = async () => {
      const isAdminPath = typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');

      if (isAdminPath) {
        try {
          const adminRes = await adminGetMeApi();
          if (adminRes.ok && adminRes.data?.user && adminRes.data.user.role === 'ADMIN') {
            const adminProfile = mapNodeUserToUser(adminRes.data.user);
            setUser(adminProfile);
            localStorage.setItem(ADMIN_USER_STORAGE_KEY, JSON.stringify(adminProfile));
            setIsLoading(false);
            return;
          }
          if (adminRes.status === 401 || adminRes.status === 403 || adminRes.status === 404) {
            localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
            localStorage.removeItem(ADMIN_USER_STORAGE_KEY);
          }
        } catch {
          console.warn('[Auth Context] Admin session lookup skipped');
        }

        const savedAdmin = localStorage.getItem(ADMIN_USER_STORAGE_KEY);
        const adminToken = localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
        if (savedAdmin && adminToken && !isJwtExpired(adminToken)) {
          try {
            const parsed = JSON.parse(savedAdmin);
            if (parsed?.role === 'ADMIN') {
              setUser(parsed);
              setIsLoading(false);
              return;
            }
          } catch {}
        }

        localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
        localStorage.removeItem(ADMIN_USER_STORAGE_KEY);
        setUser(null);
        setIsLoading(false);
        return;
      }

      try {
        const nodeRes = await nodeAuthGetMe();
        if (nodeRes.success && nodeRes.user) {
          const userProfile = mapNodeUserToUser(nodeRes.user);
          setUser(userProfile);
          localStorage.setItem('jivexa_session_user', JSON.stringify(userProfile));
          setIsLoading(false);
          return;
        }
      } catch (e) {
        console.warn('[Auth Context] Node session lookup skipped');
      }

      const savedUser = localStorage.getItem('jivexa_session_user');
      const token = localStorage.getItem('jivexa_node_jwt_token');
      if (savedUser && token && !isJwtExpired(token)) {
        try {
          const parsed = JSON.parse(savedUser);
          setUser(parsed);
          setIsLoading(false);
          return;
        } catch (e) {}
      }

      setUser(null);
      localStorage.removeItem('jivexa_session_user');
      localStorage.removeItem('jivexa_node_jwt_token');
      setIsLoading(false);
    };

    initializeAuth();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const verifyBrowserSession = async () => {
      const isAdminPath = window.location.pathname.startsWith('/admin');
      if (isAdminPath) {
        const adminToken = localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
        if (!adminToken || isJwtExpired(adminToken)) {
          localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
          localStorage.removeItem(ADMIN_USER_STORAGE_KEY);
          setUser(null);
          return;
        }
        const adminRes = await adminGetMeApi().catch(() => null);
        if (adminRes && !adminRes.ok && (adminRes.status === 401 || adminRes.status === 403)) {
          localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
          localStorage.removeItem(ADMIN_USER_STORAGE_KEY);
          setUser(null);
        }
        return;
      }

      const token = localStorage.getItem('jivexa_node_jwt_token');
      if (!token || isJwtExpired(token)) {
        localStorage.removeItem('jivexa_session_user');
        localStorage.removeItem('jivexa_node_jwt_token');
        setUser(null);
        return;
      }
      const nodeRes = await nodeAuthGetMe().catch(() => null);
      if (nodeRes && !nodeRes.success && (nodeRes.unauthenticated || nodeRes.error === 'Session expired')) {
        setUser(null);
      }
    };

    const handleStorageChange = (e: StorageEvent) => {
      const isAdminPath = window.location.pathname.startsWith('/admin');
      if (isAdminPath && (e.key === ADMIN_TOKEN_STORAGE_KEY || e.key === null) && !e.newValue) {
        setUser(null);
      } else if (!isAdminPath && (e.key === 'jivexa_node_jwt_token' || e.key === null) && !e.newValue) {
        setUser(null);
      }
    };

    const handlePageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        void verifyBrowserSession();
      }
    };

    const handlePopState = () => {
      const isAdminPath = window.location.pathname.startsWith('/admin');
      const token = isAdminPath
        ? localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY)
        : localStorage.getItem('jivexa_node_jwt_token');
      if (!token || isJwtExpired(token)) {
        setUser(null);
      }
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  const refreshUser = async () => {
    try {
      const nodeRes = await nodeAuthGetMe();
      if (nodeRes.success && nodeRes.user) {
        const userProfile = mapNodeUserToUser(nodeRes.user);
        setUser(userProfile);
        localStorage.setItem('jivexa_session_user', JSON.stringify(userProfile));
      }
    } catch {}
  };

  // LOGIN IMPLEMENTATION (BACKEND ONLY)
  const login = async (email: string, password: string, role?: UserRole): Promise<AuthActionResult> => {
    setIsLoading(true);
    const sanitizedEmail = email.toLowerCase().trim();
    const sanitizedPassword = password.trim();

    if (!sanitizedEmail) {
      setIsLoading(false);
      return { success: false, error: 'Please enter your email address.' };
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(sanitizedEmail)) {
      setIsLoading(false);
      return { success: false, error: 'Please enter a valid email address (e.g. user@domain.com).' };
    }

    if (!sanitizedPassword) {
      setIsLoading(false);
      return { success: false, error: 'Please enter your password.' };
    }

    try {
      const nodeRes = await nodeAuthLogin(sanitizedEmail, sanitizedPassword, role);
      if (nodeRes.success && nodeRes.user) {
        const userProfile = mapNodeUserToUser(nodeRes.user);
        setUser(userProfile);
        localStorage.setItem('jivexa_session_user', JSON.stringify(userProfile));
        setIsLoading(false);
        return {
          success: true,
          role: userProfile.role,
          onboarded: userProfile.onboarded,
          onboardingStep: userProfile.onboardingStep
        };
      } else {
        setIsLoading(false);
        return {
          success: false,
          code: nodeRes.code,
          error: nodeRes.error || 'Invalid credentials or login failed.',
          message: nodeRes.message,
          requireEmailConfirmation: nodeRes.requireEmailConfirmation || nodeRes.requireOtp,
          requireOtp: nodeRes.requireOtp,
          otpPurpose: nodeRes.otpPurpose,
          expiresInSeconds: nodeRes.expiresInSeconds,
          cooldownSeconds: nodeRes.cooldownSeconds,
          retryAfterSeconds: nodeRes.retryAfterSeconds,
          email: nodeRes.email || sanitizedEmail,
          maskedEmail: nodeRes.maskedEmail
        };
      }
    } catch (e: any) {
      setIsLoading(false);
      return {
        success: false,
        error: e.message || 'Authentication service is unavailable.'
      };
    }
  };

  // SIGNUP IMPLEMENTATION (BACKEND ONLY)
  const signup = async (
    email: string,
    name: string,
    role: UserRole,
    password?: string,
    extraFields?: Record<string, any>
  ): Promise<AuthActionResult> => {
    setIsLoading(true);
    let sanitizedEmail = email.toLowerCase().trim();
    const sanitizedName = name.trim();
    const sanitizedPassword = (password || '').trim();

    if (!sanitizedName) {
      setIsLoading(false);
      return { success: false, error: 'Full name is required.' };
    }
    if (sanitizedName.length < 3) {
      setIsLoading(false);
      return { success: false, error: 'Name must be at least 3 characters long.' };
    }

    if (!sanitizedEmail) {
      setIsLoading(false);
      return { success: false, error: 'Please enter an email address.' };
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (sanitizedEmail.includes('@') && !emailRegex.test(sanitizedEmail)) {
      setIsLoading(false);
      return { success: false, error: 'Invalid email address format (e.g. user@domain.com).' };
    }
    if (!sanitizedEmail.includes('@')) {
      sanitizedEmail = `${sanitizedEmail}@jivexa.com`;
    }

    if (!sanitizedPassword) {
      setIsLoading(false);
      return { success: false, error: 'Please choose a password.' };
    }
    if (sanitizedPassword.length < 8) {
      setIsLoading(false);
      return { success: false, error: 'Password must be at least 8 characters long.' };
    }
    if (!/[A-Z]/.test(sanitizedPassword)) {
      setIsLoading(false);
      return { success: false, error: 'Password must contain at least one uppercase letter (A-Z).' };
    }
    if (!/[a-z]/.test(sanitizedPassword)) {
      setIsLoading(false);
      return { success: false, error: 'Password must contain at least one lowercase letter (a-z).' };
    }
    if (!/[0-9]/.test(sanitizedPassword)) {
      setIsLoading(false);
      return { success: false, error: 'Password must contain at least one number (0-9).' };
    }
    if (!/[^A-Za-z0-9]/.test(sanitizedPassword)) {
      setIsLoading(false);
      return { success: false, error: 'Password must contain at least one special symbol (@!#$ etc.).' };
    }

    try {
      const nodeRes = await nodeAuthSignup(sanitizedName, sanitizedEmail, sanitizedPassword, role, extraFields);
      if (nodeRes.success) {
        if (nodeRes.requireOtp || nodeRes.requireEmailConfirmation || !nodeRes.token) {
          setIsLoading(false);
          return {
            success: true,
            role,
            requireEmailConfirmation: true,
            requireOtp: true,
            otpPurpose: nodeRes.otpPurpose || 'signup_verification',
            expiresInSeconds: nodeRes.expiresInSeconds,
            cooldownSeconds: nodeRes.cooldownSeconds,
            retryAfterSeconds: nodeRes.retryAfterSeconds,
            email: nodeRes.email || sanitizedEmail,
            maskedEmail: nodeRes.maskedEmail,
            message: nodeRes.message
          };
        }

        if (nodeRes.user) {
          const userProfile = mapNodeUserToUser(nodeRes.user);
          setUser(userProfile);
          localStorage.setItem('jivexa_session_user', JSON.stringify(userProfile));
          setIsLoading(false);
          return {
            success: true,
            role: userProfile.role,
            onboarded: userProfile.onboarded,
            onboardingStep: userProfile.onboardingStep,
            requireEmailConfirmation: false,
            requireOtp: false,
            message: nodeRes.message
          };
        } else {
          setIsLoading(false);
          return {
            success: true,
            role,
            requireEmailConfirmation: false,
            requireOtp: false,
            message: nodeRes.message
          };
        }
      } else {
        setIsLoading(false);
        return {
          success: false,
          code: nodeRes.code,
          error: nodeRes.error || 'Registration failed.',
          requireEmailConfirmation: Boolean(nodeRes.requireEmailConfirmation || nodeRes.requireOtp),
          requireOtp: Boolean(nodeRes.requireOtp),
          otpPurpose: nodeRes.otpPurpose,
          expiresInSeconds: nodeRes.expiresInSeconds,
          cooldownSeconds: nodeRes.cooldownSeconds,
          retryAfterSeconds: nodeRes.retryAfterSeconds,
          email: nodeRes.email || sanitizedEmail,
          maskedEmail: nodeRes.maskedEmail
        };
      }
    } catch (e: any) {
      setIsLoading(false);
      return {
        success: false,
        error: e.message || 'Authentication service is unavailable.'
      };
    }
  };

  const verifyEmail = async (
    code: string,
    emailTarget?: string,
    purpose: string = 'signup_verification'
  ): Promise<AuthActionResult> => {
    setIsLoading(true);
    try {
      const targetEmail = emailTarget || user?.email || '';
      const nodeRes = await nodeAuthVerifyOTP(targetEmail, code, purpose);
      if (nodeRes.success && nodeRes.preRegistration && nodeRes.verificationToken) {
        setIsLoading(false);
        return {
          success: true,
          verified: true,
          preRegistration: true,
          verificationToken: nodeRes.verificationToken,
          email: nodeRes.email || targetEmail,
          expiresInSeconds: nodeRes.expiresInSeconds,
          otpPurpose: nodeRes.otpPurpose || purpose,
          message: nodeRes.message
        };
      }
      if (nodeRes.success && nodeRes.user) {
        const userProfile = mapNodeUserToUser(nodeRes.user);
        setUser(userProfile);
        localStorage.setItem('jivexa_session_user', JSON.stringify(userProfile));
        setIsLoading(false);
        return {
          success: true,
          verified: true,
          role: userProfile.role,
          onboarded: userProfile.onboarded,
          onboardingStep: userProfile.onboardingStep,
          otpPurpose: nodeRes.otpPurpose || purpose,
          message: nodeRes.message
        };
      } else {
        setIsLoading(false);
        return {
          success: false,
          code: nodeRes.code,
          attemptsRemaining: nodeRes.attemptsRemaining,
          error: nodeRes.error || 'Invalid 6-digit OTP code.'
        };
      }
    } catch (e: any) {
      setIsLoading(false);
      return { success: false, error: e.message || 'OTP verification failed.' };
    }
  };

  const sendOTP = async (
    emailTarget?: string,
    purpose: string = 'signup_verification',
    extra?: { preSignup?: boolean; name?: string }
  ): Promise<AuthActionResult> => {
    const targetEmail = emailTarget || user?.email || '';
    if (!targetEmail || !targetEmail.includes('@') || !targetEmail.includes('.')) {
      return { success: false, error: 'Please enter a valid, complete email address (e.g. user@domain.com)' };
    }
    try {
      const nodeRes = await nodeAuthSendOTP(targetEmail, purpose, extra);
      if (nodeRes.success) {
        return {
          success: true,
          preRegistration: nodeRes.preRegistration,
          message: nodeRes.message,
          otpPurpose: nodeRes.otpPurpose || purpose,
          email: nodeRes.email || targetEmail,
          maskedEmail: nodeRes.maskedEmail,
          expiresInSeconds: nodeRes.expiresInSeconds,
          cooldownSeconds: nodeRes.cooldownSeconds,
          previewUrl: nodeRes.previewUrl
        };
      } else {
        return {
          success: false,
          code: nodeRes.code,
          retryAfterSeconds: nodeRes.retryAfterSeconds,
          cooldownSeconds: nodeRes.cooldownSeconds,
          maskedEmail: nodeRes.maskedEmail,
          error: nodeRes.error || 'Failed to dispatch OTP email.'
        };
      }
    } catch (e: any) {
      return { success: false, error: 'Could not send OTP email. Please try again.' };
    }
  };

  const resendVerificationEmail = async (emailTarget?: string): Promise<AuthActionResult> => {
    const targetEmail = (emailTarget || user?.email || '').trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes('@') || !targetEmail.includes('.')) {
      return { success: false, error: 'Please enter a valid email address (e.g. user@domain.com)' };
    }
    try {
      const nodeRes = await nodeAuthResendVerification(targetEmail);
      if (nodeRes.success) {
        return {
          success: true,
          message: nodeRes.message || 'Verification email resent successfully.',
          maskedEmail: nodeRes.maskedEmail
        };
      }
      return { success: false, error: nodeRes.error || 'Failed to resend verification email.' };
    } catch (e: any) {
      return { success: false, error: 'Could not send verification email. Please try again.' };
    }
  };

  const submitRoleVerification = async (payload: Record<string, any>): Promise<AuthActionResult> => {
    try {
      const nodeRes = await nodeAuthSubmitVerification(payload);
      if (!nodeRes.success) {
        return { success: false, error: nodeRes.error || 'Verification submission failed.' };
      }
      if (nodeRes.user) {
        const updatedProfile = mapNodeUserToUser(nodeRes.user);
        setUser(updatedProfile);
        localStorage.setItem('jivexa_session_user', JSON.stringify(updatedProfile));
      } else if (user) {
        await refreshUser();
      }
      return {
        success: true,
        message: nodeRes.message || 'Verification submitted.',
        accountStatus: nodeRes.accountStatus || 'PENDING_VERIFICATION'
      };
    } catch (e: any) {
      return { success: false, error: e.message || 'Failed to submit verification details.' };
    }
  };

  const resetPassword = async (email: string): Promise<{ success: boolean; error?: string; message?: string }> => {
    const sanitizedEmail = email.toLowerCase().trim();
    if (!sanitizedEmail || !sanitizedEmail.includes('@')) {
      return { success: false, error: 'Please enter a valid email address.' };
    }
    const res = await nodeAuthForgotPassword(sanitizedEmail);
    return res.success
      ? { success: true, message: res.message }
      : { success: false, error: res.error || 'Password reset request failed.' };
  };

  const completePasswordReset = async (
    email: string,
    resetToken: string,
    newPassword: string
  ): Promise<{ success: boolean; error?: string; message?: string }> => {
    const res = await nodeAuthResetPassword(email.toLowerCase().trim(), resetToken.trim(), newPassword);
    return res.success
      ? { success: true, message: res.message }
      : { success: false, error: res.error || 'Password reset failed.' };
  };

  const applyForRole = async (payload: Record<string, any>): Promise<AuthActionResult> => {
    const res = await nodeAuthApplyRole(payload);
    if (res.success && res.user) {
      const updatedUser = mapNodeUserToUser(res.user);
      setUser(updatedUser);
      localStorage.setItem('jivexa_session_user', JSON.stringify(updatedUser));
      return { success: true, message: res.message, role: updatedUser.role };
    }
    return { success: false, error: res.error || 'Failed to apply for additional role' };
  };

  const switchActiveRole = async (targetRole: 'PATIENT' | 'DOCTOR'): Promise<AuthActionResult> => {
    const res = await nodeAuthSwitchRole(targetRole);
    if (res.success && res.user) {
      const updatedUser = mapNodeUserToUser(res.user);
      setUser(updatedUser);
      localStorage.setItem('jivexa_session_user', JSON.stringify(updatedUser));
      return { success: true, message: res.message, role: updatedUser.role };
    }
    return { success: false, error: res.error || 'Failed to switch active role' };
  };

  const updateOnboarding = async (data: Partial<User> & Record<string, any>): Promise<{ success: boolean; error?: string }> => {
    if (!user) return { success: false, error: 'Not authenticated' };

    const apiRes = await nodeAuthUpdateProfile(data);
    if (apiRes.success && apiRes.user) {
      const updatedUser = mapNodeUserToUser(apiRes.user);
      setUser(updatedUser);
      localStorage.setItem('jivexa_session_user', JSON.stringify(updatedUser));
      return { success: true };
    }

    if (apiRes.error) {
      return { success: false, error: apiRes.error };
    }

    const updatedUser = { ...user, ...data, onboarded: true, updatedAt: new Date().toISOString() };
    setUser(updatedUser);
    localStorage.setItem('jivexa_session_user', JSON.stringify(updatedUser));
    return { success: true };
  };

  const uploadProfilePhoto = async (file: File): Promise<{ success: boolean; avatarUrl?: string; error?: string }> => {
    try {
      const res = await nodeAuthUploadProfilePhoto(file);
      if (res.success && res.avatarUrl) {
        if (user) {
          const updated = { ...user, avatarUrl: res.avatarUrl };
          setUser(updated);
          localStorage.setItem('jivexa_session_user', JSON.stringify(updated));
        }
        return { success: true, avatarUrl: res.avatarUrl };
      }
      return { success: false, error: res.error || 'Failed to upload photo' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Error uploading profile photo' };
    }
  };

  const removeProfilePhoto = async (): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await nodeAuthRemoveProfilePhoto();
      if (res.success) {
        if (user) {
          const updated = { ...user, avatarUrl: '' };
          setUser(updated);
          localStorage.setItem('jivexa_session_user', JSON.stringify(updated));
        }
        return { success: true };
      }
      return { success: false, error: res.error || 'Failed to remove photo' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Error removing profile photo' };
    }
  };

  const adminLogin = async (email: string, password: string): Promise<AuthActionResult> => {
    setIsLoading(true);
    const sanitizedEmail = email.toLowerCase().trim();
    const sanitizedPassword = password;

    if (!sanitizedEmail || !sanitizedPassword) {
      setIsLoading(false);
      return { success: false, error: 'Administrator email and password are required.' };
    }

    try {
      const res = await adminLoginApi(sanitizedEmail, sanitizedPassword);
      if (res.ok && res.data?.success && res.data?.user) {
        const userProfile = mapNodeUserToUser(res.data.user);
        setUser(userProfile);
        localStorage.setItem(ADMIN_USER_STORAGE_KEY, JSON.stringify(userProfile));
        setIsLoading(false);
        return { success: true, role: userProfile.role };
      }
      setIsLoading(false);
      return {
        success: false,
        error: res.data?.error || 'Invalid administrator credentials.'
      };
    } catch (err: any) {
      setIsLoading(false);
      return {
        success: false,
        error: err.message || 'Admin authentication service unavailable.'
      };
    }
  };

  const logout = async () => {
    const isAdminSession = user?.role === 'ADMIN' || (typeof window !== 'undefined' && window.location.pathname.startsWith('/admin'));
    setUser(null);
    if (isAdminSession) {
      await adminLogoutApi();
      return;
    }
    await nodeAuthLogout();
    localStorage.removeItem('jivexa_session_user');
    localStorage.removeItem('jivexa_node_jwt_token');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user?.role || null,
        roles: user?.roles || (user?.role ? [user.role] : []),
        isAuthenticated: !!user,
        isLoading,
        login,
        adminLogin,
        signup,
        verifyEmail,
        sendOTP,
        resendVerificationEmail,
        submitRoleVerification,
        applyForRole,
        switchActiveRole,
        resetPassword,
        completePasswordReset,
        updateOnboarding,
        refreshUser,
        uploadProfilePhoto,
        removeProfilePhoto,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
