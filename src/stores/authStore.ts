import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AuthState,
  LoginCredentials,
  RegisterCredentials,
  RegisterResult,
  OAuthProvider,
} from '../types/auth';
import { authService } from '../services/authService';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { User } from '../types/auth';

const GUEST_USER: User = {
  id: 'guest-user',
  email: 'guest@localhost',
  isGuest: true,
};

function mapSessionUser(session: {
  user: {
    id: string;
    email?: string | null;
    user_metadata?: { username?: string };
  };
  access_token: string;
}) {
  return {
    user: {
      id: session.user.id,
      email: session.user.email || '',
      username: session.user.user_metadata?.username,
      user_metadata: session.user.user_metadata,
    },
    token: session.access_token,
    isAuthenticated: true,
  };
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: isSupabaseConfigured ? null : GUEST_USER,
      token: null,
      isAuthenticated: !isSupabaseConfigured,
      isLoading: false,
      error: null,

      login: async (credentials: LoginCredentials) => {
        set({ isLoading: true, error: null });
        try {
          const response = await authService.login(credentials);
          set({
            user: response.user,
            token: response.session?.access_token || null,
            isAuthenticated: true,
            isLoading: false,
            error: null,
          });
        } catch (error) {
          set({
            error: error instanceof Error ? error.message : 'Login failed',
            isLoading: false,
          });
          throw error;
        }
      },

      register: async (
        credentials: RegisterCredentials
      ): Promise<RegisterResult> => {
        set({ isLoading: true, error: null });
        try {
          const response = await authService.register(credentials);

          if (response.needsEmailConfirmation) {
            set({
              user: null,
              token: null,
              isAuthenticated: false,
              isLoading: false,
              error: null,
            });
            return { needsEmailConfirmation: true };
          }

          set({
            user: response.user,
            token: response.session?.access_token || null,
            isAuthenticated: true,
            isLoading: false,
            error: null,
          });
          return {};
        } catch (error) {
          set({
            error:
              error instanceof Error ? error.message : 'Registration failed',
            isLoading: false,
          });
          throw error;
        }
      },

      loginWithOAuth: async (provider: OAuthProvider) => {
        set({ isLoading: true, error: null });
        try {
          await authService.loginWithOAuth(provider);
        } catch (error) {
          set({
            error:
              error instanceof Error
                ? error.message
                : 'Social sign-in failed',
            isLoading: false,
          });
          throw error;
        }
      },

      logout: async () => {
        try {
          await authService.logout();
        } catch {
          // Always clear local session so the UI cannot stay signed in.
        } finally {
          set({
            user: null,
            token: null,
            isAuthenticated: false,
            error: null,
            isLoading: false,
          });
        }
      },

      requestPasswordReset: async (email: string) => {
        set({ isLoading: true, error: null });
        try {
          await authService.requestPasswordReset(email);
          set({ isLoading: false, error: null });
        } catch (error) {
          set({
            error:
              error instanceof Error
                ? error.message
                : 'Password reset failed',
            isLoading: false,
          });
          throw error;
        }
      },

      updatePassword: async (password: string) => {
        set({ isLoading: true, error: null });
        try {
          await authService.updatePassword(password);
          set({ isLoading: false, error: null });
        } catch (error) {
          set({
            error:
              error instanceof Error
                ? error.message
                : 'Could not update password',
            isLoading: false,
          });
          throw error;
        }
      },

      clearError: () => set({ error: null }),
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);

if (isSupabaseConfigured) {
  supabase.auth.getSession().then(({ data: { session } }) => {
    if (session?.user) {
      useAuthStore.setState(mapSessionUser(session));
    } else {
      useAuthStore.setState({
        user: null,
        token: null,
        isAuthenticated: false,
      });
    }
  });
  
  supabase.auth.onAuthStateChange((_event, session) => {
    if (session?.user) {
      useAuthStore.setState(mapSessionUser(session));
    } else {
      useAuthStore.setState({
        user: null,
        token: null,
        isAuthenticated: false,
      });
    }
  });
}
