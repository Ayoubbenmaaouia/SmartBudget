import { Stack } from 'expo-router';

import { useOnboarding } from '@/context/onboarding';

export default function AuthLayout() {
  const { done } = useOnboarding();

  // The first available screen is the initial one: the intro on first launch, then login.
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!done} redirectTo="/login">
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Screen name="login" />
      <Stack.Screen name="register" />
    </Stack>
  );
}
