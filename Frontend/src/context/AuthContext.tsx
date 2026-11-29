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
  nodeAuthUpdateProfile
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
  email: string;
  name: string;
  role: UserRole;
  healthId?: string;
  verified: boolean;
  emailVerified?: boolean;
  accountStatus?: string;
  onboarded: boolean;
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
  requireOtp?: boolean;
  requireEmailConfirmation?: boolean;
  email?: string;
  maskedEmail?: string;
  role?: UserRole;
  message?: string;
  previewUrl?: string;
  accountStatus?: string;
}

interface AuthContextType {
  user: User | null;
  role: UserRole | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string, role?: UserRole) => Promise<AuthActionResult>;
  adminLogin: (email: string, password: string) => Promise<AuthActionResult>;
  signup: (email: string, name: string, role: UserRole, password?: string, extraFields?: Record<string, any>) => Promise<AuthActionResult>;
  verifyEmail: (code: string, email?: string) => Promise<AuthActionResult>;
  sendOTP: (email?: string) => Promise<AuthActionResult>;
  resendVerificationEmail: (email?: string) => Promise<AuthActionResult>;
  submitRoleVerification: (payload: Record<string, any>) => Promise<AuthActionResult>;
  resetPassword: (email: string) => Promise<{ success: boolean; error?: string }>;
  updateOnboarding: (data: Partial<User> & Record<string, any>) => Promise<{ success: boolean; error?: string }>;
  refreshUser: () => Promise<void>;
  uploadProfilePhoto: (file: File) => Promise<{ success: boolean; avatarUrl?: string; error?: string }>;
  removeProfilePhoto: () => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const mapNodeUserToUser = (nodeUser: any): User => ({
  id: nodeUser.id || nodeUser._id || `node_${Date.now()}`,
  email: nodeUser.email,
  name: nodeUser.name,
  role: (nodeUser.role || 'PATIENT') as UserRole,
  healthId: nodeUser.healthId || nodeUser.health_id,
  verified: Boolean(nodeUser.emailVerified || nodeUser.verified),
  emailVerified: Boolean(nodeUser.emailVerified),
  accountStatus: nodeUser.accountStatus || 'ACTIVE',
  onboarded: true,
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
        if (savedAdmin && adminToken) {
          try {
            const parsed = JSON.parse(savedAdmin);
            if (parsed?.role === 'ADMIN') {
              setUser(parsed);
              setIsLoading(false);
              return;
            }
          } catch {}
        }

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
      if (savedUser && token) {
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
        return { success: true, role: userProfile.role };
      } else {
        setIsLoading(false);
        return {
          success: false,
          error: nodeRes.error || 'Invalid credentials or login failed.',
          requireEmailConfirmation: nodeRes.requireEmailConfirmation || nodeRes.requireOtp,
          requireOtp: nodeRes.requireOtp,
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
        if (nodeRes.user) {
          const userProfile = mapNodeUserToUser(nodeRes.user);
          setUser(userProfile);
          localStorage.setItem('jivexa_session_user', JSON.stringify(userProfile));
          setIsLoading(false);
          return {
            success: true,
            role: userProfile.role,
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
          error: nodeRes.error || 'Registration failed.',
          requireEmailConfirmation: false,
          requireOtp: false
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

  const verifyEmail = async (code: string, emailTarget?: string): Promise<AuthActionResult> => {
    setIsLoading(true);
    try {
      const targetEmail = emailTarget || user?.email || '';
      const nodeRes = await nodeAuthVerifyOTP(targetEmail, code);
      if (nodeRes.success && nodeRes.user) {
        const userProfile = mapNodeUserToUser(nodeRes.user);
        setUser(userProfile);
        localStorage.setItem('jivexa_session_user', JSON.stringify(userProfile));
        setIsLoading(false);
        return { success: true, role: userProfile.role, message: nodeRes.message };
      } else {
        setIsLoading(false);
        return { success: false, error: nodeRes.error || 'Invalid 6-digit OTP code.' };
      }
    } catch (e: any) {
      setIsLoading(false);
      return { success: false, error: e.message || 'OTP verification failed.' };
    }
  };

  const sendOTP = async (emailTarget?: string): Promise<AuthActionResult> => {
    const targetEmail = emailTarget || user?.email || '';
    if (!targetEmail || !targetEmail.includes('@') || !targetEmail.includes('.')) {
      return { success: false, error: 'Please enter a valid, complete email address (e.g. user@domain.com)' };
    }
    try {
      const nodeRes = await nodeAuthSendOTP(targetEmail);
      if (nodeRes.success) {
        return { success: true, message: nodeRes.message, maskedEmail: nodeRes.maskedEmail, previewUrl: nodeRes.previewUrl };
      } else {
        return { success: false, error: nodeRes.error || 'Failed to dispatch OTP email.' };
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
      if (user) {
        await refreshUser();
      }
      return { success: true, message: nodeRes.message || 'Verification submitted.', accountStatus: nodeRes.accountStatus || 'PENDING_VERIFICATION' };
    } catch (e: any) {
      return { success: false, error: e.message || 'Failed to submit verification details.' };
    }
  };

  const resetPassword = async (email: string): Promise<{ success: boolean; error?: string }> => {
    const sanitizedEmail = email.toLowerCase().trim();
    if (!sanitizedEmail || !sanitizedEmail.includes('@')) {
      return { success: false, error: 'Please enter a valid email address.' };
    }
    try {
      const sendRes = await sendOTP(sanitizedEmail);
      if (sendRes.success) {
        return { success: true };
      }
      return { success: false, error: sendRes.error || 'Password reset request failed.' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Password reset request failed.' };
    }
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

  const logout = () => {
    const isAdminSession = user?.role === 'ADMIN' || (typeof window !== 'undefined' && window.location.pathname.startsWith('/admin'));
    if (isAdminSession) {
      adminLogoutApi();
      setUser(null);
      return;
    }
    nodeAuthLogout();
    setUser(null);
    localStorage.removeItem('jivexa_session_user');
    localStorage.removeItem('jivexa_node_jwt_token');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user?.role || null,
        isAuthenticated: !!user,
        isLoading,
        login,
        adminLogin,
        signup,
        verifyEmail,
        sendOTP,
        resendVerificationEmail,
        submitRoleVerification,
        resetPassword,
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
