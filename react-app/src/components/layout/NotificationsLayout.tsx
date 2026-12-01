/**
 * Shell for the shared notification center (Task 11).
 *
 * Customers read notifications inside the dashboard shell so the bell tray's
 * "view all" link never drops them back into the storefront chrome. Admins
 * have their own `/admin/notifications` screen, so the shared path sends them
 * into the admin shell instead of the storefront one.
 */
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth-context';
import { CustomerLayout } from './CustomerLayout';

export function NotificationsLayout() {
  const { userType } = useAuth();

  if (userType === 'admin') {
    return <Navigate to="/admin/notifications" replace />;
  }

  return <CustomerLayout />;
}
