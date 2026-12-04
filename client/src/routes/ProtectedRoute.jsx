import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LoadingSpinner } from '../components/ui/StatusBadge';

export function RequireAuth() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingSpinner label="Verifying session..." />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'student' && user.needsOnboarding) {
    return <Navigate to="/onboarding" replace />;
  }
  return <Outlet />;
}

export function RequireOnboarding() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingSpinner label="Preparing student onboarding..." />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'admin') return <Navigate to="/admin" replace />;
  if (!user.needsOnboarding) return <Navigate to="/student" replace />;
  return <Outlet />;
}

export function RequireAdmin() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingSpinner label="Verifying administrator authorization..." />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') return <Navigate to="/student" replace />;
  return <Outlet />;
}

export function GuestOnly() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingSpinner label="Loading..." />;
  if (user) {
    if (user.role === 'admin') return <Navigate to="/admin" replace />;
    return <Navigate to={user.needsOnboarding ? '/onboarding' : '/student'} replace />;
  }
  return <Outlet />;
}
