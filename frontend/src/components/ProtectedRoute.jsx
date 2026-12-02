import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import AccessDenied from './AccessDenied';
import { Spinner } from './ui';

const PORTALS = ['student', 'doctor', 'admin'];

// Deny by default, in the browser: not signed in -> that portal's login; wrong role -> Access Denied.
// This is a UX layer only. The backend independently checks every API call.
export default function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Spinner label="Checking your session..." />;
  if (!user) {
    const area = location.pathname.split('/')[1];
    const target = PORTALS.includes(area) ? `/login/${area}` : '/login';
    return <Navigate to={target} replace state={{ from: location.pathname }} />;
  }
  if (roles && !roles.includes(user.role)) {
    return <AccessDenied message={`Your account is a ${user.role} account, which is not permitted in this area.`} />;
  }
  return children;
}
