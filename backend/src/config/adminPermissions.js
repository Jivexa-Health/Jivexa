/**
 * JIVEXA Centralized Admin Role-Based Access Control (RBAC) Matrix
 */

const ADMIN_ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  VERIFICATION_ADMIN: 'VERIFICATION_ADMIN',
  SUPPORT_ADMIN: 'SUPPORT_ADMIN',
  OPERATIONS_ADMIN: 'OPERATIONS_ADMIN',
  TECHNICAL_ADMIN: 'TECHNICAL_ADMIN'
};

const ROLE_DEFINITIONS = [
  {
    key: ADMIN_ROLES.SUPER_ADMIN,
    label: 'Super Admin',
    description: 'Full platform control including Admin account creation, role assignments, system settings, and security governance.',
    permissions: ['*']
  },
  {
    key: ADMIN_ROLES.VERIFICATION_ADMIN,
    label: 'Verification Admin',
    description: 'Reviews doctor NMC/medical council credentials, approves/rejects/requests additional info, and audits doctor verification logs.',
    permissions: [
      'overview:read',
      'doctors:read',
      'doctors:verify',
      'notifications:read',
      'security_logs:read'
    ]
  },
  {
    key: ADMIN_ROLES.SUPPORT_ADMIN,
    label: 'Support Admin',
    description: 'Manages patient and doctor support tickets, complaints, account status reviews, and operational announcements.',
    permissions: [
      'overview:read',
      'patients:read',
      'patients:status',
      'doctors:read',
      'appointments:read',
      'support:read',
      'support:write',
      'notifications:read',
      'notifications:write'
    ]
  },
  {
    key: ADMIN_ROLES.OPERATIONS_ADMIN,
    label: 'Operations Admin',
    description: 'Oversees appointment workflows, patient & doctor directories, consent oversight, and platform operational analytics.',
    permissions: [
      'overview:read',
      'patients:read',
      'doctors:read',
      'appointments:read',
      'appointments:write',
      'health_records:read',
      'analytics:read',
      'notifications:read',
      'notifications:write'
    ]
  },
  {
    key: ADMIN_ROLES.TECHNICAL_ADMIN,
    label: 'Technical Admin',
    description: 'Monitors Gemini AI health/fallback/quotas, backend performance, security audit logs, and technical settings.',
    permissions: [
      'overview:read',
      'ai:read',
      'health_records:read',
      'analytics:read',
      'security_logs:read',
      'settings:read',
      'settings:write'
    ]
  }
];

const getPermissionsForAdminRole = (adminRole, customPermissions) => {
  if (Array.isArray(customPermissions) && customPermissions.length > 0) {
    return customPermissions;
  }
  const resolvedRole = adminRole && ADMIN_ROLES[adminRole] ? adminRole : ADMIN_ROLES.SUPER_ADMIN;
  const def = ROLE_DEFINITIONS.find((r) => r.key === resolvedRole);
  return def ? [...def.permissions] : ['*'];
};

const hasAdminPermission = (user, requiredPermission) => {
  if (!user || user.role !== 'ADMIN') return false;
  if (user.accountStatus === 'SUSPENDED') return false;

  const adminRole = user.adminRole || ADMIN_ROLES.SUPER_ADMIN;
  if (adminRole === ADMIN_ROLES.SUPER_ADMIN) return true;

  const perms = getPermissionsForAdminRole(adminRole, user.adminPermissions);
  if (perms.includes('*')) return true;
  if (!requiredPermission) return true;
  return perms.includes(requiredPermission);
};

module.exports = {
  ADMIN_ROLES,
  ROLE_DEFINITIONS,
  getPermissionsForAdminRole,
  hasAdminPermission
};
