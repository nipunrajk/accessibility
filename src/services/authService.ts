import { supabase } from '../lib/supabase';
import type {
  LoginCredentials,
  RegisterCredentials,
  AuthResponse,
  User,
  OAuthProvider,
} from '../types/auth';

function mapUser(user: {
  id: string;
  email?: string | null;
  user_metadata?: { username?: string };
}): User {
  return {
    id: user.id,
    email: user.email || '',
    username: user.user_metadata?.username,
    user_metadata: user.user_metadata,
  };
}

function redirectTo(path: string) {
  return `${window.location.origin}${path}`;
}

export const authService = {
  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: credentials.email,
      password: credentials.password,
    });

    if (error) {
      throw new Error(error.message);
    }

    if (!data.user || !data.session) {
      throw new Error('Login failed');
    }

    return {
      user: mapUser(data.user),
      session: {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      },
    };
  },

  async register(credentials: RegisterCredentials): Promise<AuthResponse> {
    const { data, error } = await supabase.auth.signUp({
      email: credentials.email,
      password: credentials.password,
      options: {
        data: {
          username: credentials.username,
        },
        emailRedirectTo: redirectTo('/login'),
      },
    });

    if (error) {
      throw new Error(error.message);
    }

    if (!data.user) {
      throw new Error('Registration failed');
    }

    if (!data.session) {
      return {
        user: mapUser(data.user),
        session: null,
        needsEmailConfirmation: true,
      };
    }

    return {
      user: {
        ...mapUser(data.user),
        username: credentials.username,
      },
      session: {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      },
    };
  },

  async loginWithOAuth(provider: OAuthProvider): Promise<void> {
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: redirectTo('/analyzer'),
      },
    });

    if (error) {
      throw new Error(error.message);
    }
  },

  async requestPasswordReset(email: string): Promise<void> {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: redirectTo('/reset-password'),
    });

    if (error) {
      throw new Error(error.message);
    }
  },

  async updatePassword(password: string): Promise<void> {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      throw new Error(error.message);
    }
  },

  async logout(): Promise<void> {
    const { error } = await supabase.auth.signOut();
    if (error) {
      throw new Error(error.message);
    }
  },

  async getCurrentUser(): Promise<User | null> {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return null;
    }

    return mapUser(user);
  },

  async refreshSession() {
    const { data, error } = await supabase.auth.refreshSession();
    if (error) {
      throw new Error(error.message);
    }
    return data.session;
  },
};
