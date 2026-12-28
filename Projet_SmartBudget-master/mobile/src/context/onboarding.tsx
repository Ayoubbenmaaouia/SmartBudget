import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

const KEY = 'smartbudget.onboarding_done';

type OnboardingState = {
  /** True once the user went through the intro slides (stored on the device). */
  done: boolean;
  isLoading: boolean;
  complete: () => Promise<void>;
  /** Dev helper: show the intro again. */
  reset: () => Promise<void>;
};

const OnboardingContext = createContext<OnboardingState | null>(null);

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [done, setDone] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    SecureStore.getItemAsync(KEY)
      .then((v) => setDone(v === '1'))
      .finally(() => setIsLoading(false));
  }, []);

  const complete = useCallback(async () => {
    await SecureStore.setItemAsync(KEY, '1');
    setDone(true);
  }, []);

  const reset = useCallback(async () => {
    await SecureStore.deleteItemAsync(KEY);
    setDone(false);
  }, []);

  const value = useMemo(() => ({ done, isLoading, complete, reset }), [done, isLoading, complete, reset]);
  return <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>;
}

export function useOnboarding() {
  const ctx = useContext(OnboardingContext);
  if (!ctx) throw new Error('useOnboarding must be used inside <OnboardingProvider>');
  return ctx;
}
