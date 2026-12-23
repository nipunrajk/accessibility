import { ReactNode, useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import LoadingState from './LoadingState';

interface RouteGuardProps {
  children: ReactNode;
}

const SESSION_CHECK_TIMEOUT_MS = 2500;

function useSessionCheck() {
  const [isChecking, setIsChecking] = useState(isSupabaseConfigured);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setIsChecking(false);
      return;
    }

    let cancelled = false;

    const timeoutId = window.setTimeout(() => {
      if (!cancelled) {
        setIsChecking(false);
      }
    }, SESSION_CHECK_TIMEOUT_MS);

    supabase.auth
      .getSession()
      .catch(() => {
        // Treat a failed lookup as "no session" so auth screens still render.
      })
      .finally(() => {
        if (!cancelled) {
          window.clearTimeout(timeoutId);
          setIsChecking(false);
        }
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, []);

  return isChecking;
}

/**
 * Blocks unauthenticated users and preserves the intended destination
 * so login can send them back after a successful sign-in.
 */
export const ProtectedRoute = ({ children }: RouteGuardProps) => {
  const { isAuthenticated, user } = useAuthStore();
  const location = useLocation();
  const isChecking = useSessionCheck();

  if (!isSupabaseConfigured || user?.isGuest) {
    return <>{children}</>;
  }

  if (isChecking) {
    return <LoadingState />;
  }

  if (!isAuthenticated) {
    return <Navigate to='/login' state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

/**
 * Sends already-signed-in users away from login/signup/forgot-password.
 * Unauthenticated visitors see the form immediately (no session spinner).
 */
export const GuestRoute = ({ children }: RouteGuardProps) => {
  const { isAuthenticated } = useAuthStore();
  const isChecking = useSessionCheck();

  if (!isSupabaseConfigured) {
    return <Navigate to='/analyzer' replace />;
  }

  if (!isChecking && isAuthenticated) {
    return <Navigate to='/analyzer' replace />;
  }

  return <>{children}</>;
};

/**
 * Root `/` redirect sends all visitors directly to the Analyzer so they can
 * use it immediately, while still being able to sign in for account features.
 */
export const RootRedirect = () => {
  return <Navigate to='/analyzer' replace />;
};

export default ProtectedRoute;
