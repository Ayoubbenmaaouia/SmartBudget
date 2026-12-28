import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { api, ApiError, setUnauthorizedHandler, type LoginInput, type RegisterInput, type User } from '@/lib/api';
import { tokenStorage } from '@/lib/token-storage';

type AuthState = {
  user: User | null;
  /** True until the stored session has been restored at startup. */
  isLoading: boolean;
  signIn: (data: LoginInput) => Promise<void>;
  signUp: (data: RegisterInput) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const signOut = useCallback(async () => {
    await tokenStorage.clear();
    setUser(null);
  }, []);

  // Restore the session: if a token is stored, check it is still valid.
  useEffect(() => {
    (async () => {
      try {
        if (await tokenStorage.get()) setUser(await api.auth.me());
      } catch (e) {
        // Only forget the token if the server rejected it, not if the server is unreachable.
        if (e instanceof ApiError && e.status === 401) await tokenStorage.clear();
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => void signOut());
    return () => setUnauthorizedHandler(null);
  }, [signOut]);

  const signIn = useCallback(async (data: LoginInput) => {
    const res = await api.auth.login(data);
    await tokenStorage.set(res.access_token);
    setUser(res.user);
  }, []);

  const signUp = useCallback(async (data: RegisterInput) => {
    const res = await api.auth.register(data);
    await tokenStorage.set(res.access_token);
    setUser(res.user);
  }, []);

  const value = useMemo(
    () => ({ user, isLoading, signIn, signUp, signOut }),
    [user, isLoading, signIn, signUp, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
