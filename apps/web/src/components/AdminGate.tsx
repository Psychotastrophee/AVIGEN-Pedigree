import { lazy, Suspense } from 'react';
import { Navigate } from 'react-router-dom';
import { useCurrentUser } from '../lib/useCurrentUser';
import { Loading } from './Common';

// The admin portal is a separate download, fetched only after the server has
// confirmed the visitor is an administrator. Clients never receive its code.
const Admin = lazy(() => import('../pages/Admin'));

/**
 * Guards /admin. Signed-out visitors go to the staff sign-in page, signed-in
 * clients go back to their aviary. The API enforces the same rule on every
 * admin request, so this guard is about what people see, not the only lock.
 */
export default function AdminGate() {
  const { data, isLoading } = useCurrentUser();
  const user = data?.user;
  if (isLoading) return <Loading />;
  if (!user) return <Navigate to="/staff/sign-in" replace />;
  if (user.role !== 'ADMIN') return <Navigate to="/dashboard" replace />;
  return (
    <Suspense fallback={<Loading label="Opening the admin portal…" />}>
      <Admin />
    </Suspense>
  );
}
