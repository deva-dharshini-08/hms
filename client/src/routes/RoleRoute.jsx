/**
 * Role-based Route Component
 * 
 * Wraps routes that require specific roles or permissions.
 * Must be used inside a ProtectedRoute (user must be authenticated).
 */

import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { normalizeRoleKey } from '../pages/dashboards/roleNavigation';

/**
 * @param {Object} props
 * @param {string[]} [props.roles] - Allowed role names
 * @param {string[]} [props.permissions] - Required permission strings
 * @param {React.ReactNode} props.children
 */
export default function RoleRoute({ roles, permissions, children }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const userRole = normalizeRoleKey(user);
  const userPermissions = user.permissions || [];
  const isSuperAdmin = userRole === 'super_admin' || userPermissions.includes('*');

  // super_admin bypasses all role and permission restrictions across all modules
  if (isSuperAdmin) {
    return children;
  }

  // Check role-based access
  if (roles && roles.length > 0) {
    const normalizedRoles = roles.map((r) => normalizeRoleKey(r));

    // hospital_admin has administrative oversight over operational/clinical departments
    const isHospitalAdmin = userRole === 'hospital_admin';
    const isSuperAdminOnlyTarget = normalizedRoles.length === 1 && normalizedRoles[0] === 'super_admin';
    const hasAdminAccess = isHospitalAdmin && !isSuperAdminOnlyTarget;

    if (!normalizedRoles.includes(userRole) && !hasAdminAccess) {
      return (
        <Navigate
          to="/unauthorized"
          state={{
            attemptedPath: location.pathname || window?.location?.pathname || '',
            requiredRoles: normalizedRoles,
            userRole,
          }}
          replace
        />
      );
    }
  }

  // Check permission-based access
  if (permissions && permissions.length > 0) {
    const hasAllPermissions = permissions.every((p) => userPermissions.includes(p));
    if (!hasAllPermissions) {
      return (
        <Navigate
          to="/unauthorized"
          state={{
            attemptedPath: location.pathname || window?.location?.pathname || '',
            requiredPermissions: permissions,
            userRole,
          }}
          replace
        />
      );
    }
  }

  return children;
}
