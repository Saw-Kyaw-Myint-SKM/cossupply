import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../lib/auth-context';

/**
 * Route guards shared by the SPA router (Task 13 smoke tests import these).
 *
 * Each guard is a thin wrapper around the live auth context so the redirect
 * rules can be exercised without booting the whole application.
 */

/** Home path for an authenticated role; `null` for a signed-out visitor. */
export function homePathForRole(userType: 'customer' | 'admin' | null): string | null {
  if (userType === 'admin') return '/admin/dashboard';
  if (userType === 'customer') return '/dashboard';
  return null;
}

export function CustomerProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, userType } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // Admins have no customer dashboard or profile. Sending them to `/login`
  // would bounce an authenticated admin between `/login` and `/dashboard`
  // forever, so deep links like `/profile` land in their own area instead.
  if (userType === 'admin') {
    return <Navigate to="/admin/dashboard" replace />;
  }

  if (userType !== 'customer') {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

export function AdminProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, userType } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace />;
  }

  // Mirror of the customer guard: a signed-in customer opening an admin URL
  // must go back to their own area rather than ping-pong through `/admin/login`.
  if (userType === 'customer') {
    return <Navigate to="/dashboard" replace />;
  }

  if (userType !== 'admin') {
    return <Navigate to="/admin/login" replace />;
  }

  return <>{children}</>;
}

/** Customer or Admin: the notifications page is shared by both roles. */
export function AuthenticatedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

/**
 * Auth pages redirect an already-authenticated visitor to their role's home
 * page. The destination is derived from the role instead of a per-route prop
 * so a customer visiting an admin login page (or vice versa) can never loop.
 */
export function GuestRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, userType } = useAuth();

  if (isAuthenticated) {
    return <Navigate to={homePathForRole(userType) ?? '/dashboard'} replace />;
  }

  return <>{children}</>;
}
