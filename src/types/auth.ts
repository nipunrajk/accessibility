export interface User {
  id: string;
  email: string;
  username?: string;
  isGuest?: boolean;
  user_metadata?: {
    username?: string;
  };
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterCredentials {
  username: string;
  email: string;
  password: string;
}

export type OAuthProvider = 'github' | 'google';

export interface AuthResponse {
  user: User;
  session: {
    access_token: string;
    refresh_token: string;
  } | null;
  needsEmailConfirmation?: boolean;
}

export interface RegisterResult {
  needsEmailConfirmation?: boolean;
}

export interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (credentials: LoginCredentials) => Promise<void>;
  register: (credentials: RegisterCredentials) => Promise<RegisterResult>;
  loginWithOAuth: (provider: OAuthProvider) => Promise<void>;
  logout: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  clearError: () => void;
}
