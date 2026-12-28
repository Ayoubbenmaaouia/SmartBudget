import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand, Spacing } from '@/constants/theme';
import { api, ApiError, type Health } from '@/lib/api';
import { API_URL } from '@/lib/config';

type State = { kind: 'loading' } | { kind: 'ok'; health: Health } | { kind: 'error'; message: string };

/** Dev helper: shows whether the phone can reach the backend and the DB. */
export function ApiStatus() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  const fetchHealth = useCallback(
    () =>
      api
        .health()
        .then((health) => setState({ kind: 'ok', health }))
        .catch((e) => setState({ kind: 'error', message: e instanceof ApiError ? e.message : String(e) })),
    [],
  );

  const check = () => {
    setState({ kind: 'loading' });
    fetchHealth();
  };

  useEffect(() => {
    fetchHealth();
  }, [fetchHealth]);

  const dbOk = state.kind === 'ok' && state.health.database === 'ok';
  const color = state.kind === 'loading' ? Brand.warning : dbOk ? Brand.success : Brand.danger;

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.row}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <ThemedText type="smallBold">Connexion au serveur</ThemedText>
        {state.kind === 'loading' && <ActivityIndicator size="small" />}
      </View>

      <ThemedText type="code" themeColor="textSecondary">
        {API_URL}
      </ThemedText>

      {state.kind === 'ok' && (
        <ThemedText type="small">
          API : {state.health.status} · Base de données : {state.health.database}
        </ThemedText>
      )}
      {state.kind === 'error' && <ThemedText type="small">{state.message}</ThemedText>}

      <Pressable onPress={check} hitSlop={8}>
        <ThemedText type="linkPrimary">Réessayer</ThemedText>
      </Pressable>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing.three, borderRadius: Spacing.three, gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
