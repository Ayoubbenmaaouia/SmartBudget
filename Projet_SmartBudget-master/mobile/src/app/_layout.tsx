import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { BrandSplash } from '@/components/brand-splash';
import { AuthProvider, useAuth } from '@/context/auth';
import { OnboardingProvider, useOnboarding } from '@/context/onboarding';

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { user, isLoading: authLoading } = useAuth();
  const { done: onboardingDone, isLoading: onboardingLoading } = useOnboarding();
  const isLoading = authLoading || onboardingLoading;

  // Hide the native splash as soon as JS runs: our own BrandSplash covers the loading time.
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  if (isLoading) return <BrandSplash />;

  // Explicit redirect targets: without them, SDK 58 falls back to the first unguarded
  // route in its own order, which can land on "Unmatched Route" after sign-out.
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!!user} redirectTo={onboardingDone ? '/login' : '/onboarding'}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="transaction/new"
          options={{ presentation: 'modal', headerShown: true, headerTransparent: false, title: 'Nouvelle transaction' }}
        />
        <Stack.Screen
          name="transaction/scan"
          options={{ presentation: 'modal', headerShown: true, headerTransparent: false, title: 'Scanner un ticket' }}
        />
        <Stack.Screen
          name="transaction/[id]"
          options={{ presentation: 'modal', headerShown: true, headerTransparent: false, title: 'Modifier' }}
        />
        <Stack.Screen
          name="budget/edit"
          options={{ presentation: 'modal', headerShown: true, headerTransparent: false, title: 'Budget' }}
        />
        <Stack.Screen
          name="savings/[id]"
          options={{ presentation: 'modal', headerShown: true, headerTransparent: false, title: 'Objectif' }}
        />
        <Stack.Screen
          name="savings/edit"
          options={{ presentation: 'modal', headerShown: true, headerTransparent: false, title: 'Objectif' }}
        />
      </Stack.Protected>
      <Stack.Protected guard={!user} redirectTo="/">
        <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <OnboardingProvider>
      <AuthProvider>
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <RootNavigator />
        </ThemeProvider>
      </AuthProvider>
    </OnboardingProvider>
  );
}
