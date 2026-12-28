import { StyleSheet } from 'react-native';

import { ApiStatus } from '@/components/api-status';
import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { useOnboarding } from '@/context/onboarding';

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const onboarding = useOnboarding();
  if (!user) return null;

  return (
    <Screen title="Profil">
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="smallBold">{user.full_name}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {user.email}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Membre depuis le {new Date(user.created_at).toLocaleDateString('fr-FR')}
        </ThemedText>
      </ThemedView>
      <Button title="Se déconnecter" variant="secondary" onPress={signOut} />
      {__DEV__ && <ApiStatus />}
      {__DEV__ && (
        <Button
          title="Revoir l'introduction (dev)"
          variant="secondary"
          onPress={async () => {
            await onboarding.reset();
            await signOut();
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing.three, borderRadius: Spacing.three, gap: Spacing.one },
});
