import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormError } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { SavingsGoalCard } from '@/components/savings-goal-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, Brand, MaxContentWidth, Spacing } from '@/constants/theme';
import { api, ApiError, type SavingsOverview } from '@/lib/api';
import { formatAmount } from '@/lib/format';

/** US8: savings goals and their progress. */
export default function SavingsScreen() {
  const [overview, setOverview] = useState<SavingsOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    () =>
      api.savings
        .overview()
        .then((o) => {
          setOverview(o);
          setError(null);
        })
        .catch((e) => setError(e instanceof ApiError ? e.message : String(e))),
    [],
  );

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    load().finally(() => setRefreshing(false));
  };

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView edges={['top']} style={styles.flex}>
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
          <ThemedText type="subtitle">Épargne</ThemedText>
          <FormError message={error} />

          {overview === null ? (
            !error && <ActivityIndicator style={styles.loader} />
          ) : (
            <>
              <View style={styles.summary}>
                <ThemedText type="small" style={styles.onBrandMuted}>
                  Total épargné
                </ThemedText>
                <ThemedText style={styles.total} numberOfLines={1} adjustsFontSizeToFit>
                  {formatAmount(overview.total_saved)}
                </ThemedText>
                <ThemedText type="small" style={styles.onBrandMuted}>
                  {overview.monthly_capacity > 0
                    ? `Vous mettez de côté ${formatAmount(overview.monthly_capacity)} / mois en moyenne (revenus − dépenses, 3 derniers mois)`
                    : 'Vos dépenses dépassent vos revenus ces derniers mois : épargner sera difficile.'}
                </ThemedText>
              </View>

              {overview.goals.length === 0 ? (
                <ThemedView type="backgroundElement" style={styles.card}>
                  <ThemedText type="smallBold">Aucun objectif d’épargne</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    Fixez un objectif (ex. Ordinateur portable : 2 500 DT avant juin). SmartBudget suit vos versements,
                    vous dit combien mettre de côté chaque mois et si vous êtes en retard.
                  </ThemedText>
                </ThemedView>
              ) : (
                overview.goals.map((g) => (
                  <SavingsGoalCard key={g.id} goal={g} onPress={() => router.push(`/savings/${g.id}`)} />
                ))
              )}
            </>
          )}

          <Button title="+ Nouvel objectif" variant="secondary" onPress={() => router.push('/savings/edit')} />
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    padding: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.four,
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  loader: { marginTop: Spacing.five },
  summary: { backgroundColor: Brand.navy, borderRadius: Spacing.three, padding: Spacing.four, gap: Spacing.two },
  total: { color: '#fff', fontSize: 32, lineHeight: 40, fontWeight: '700' },
  onBrandMuted: { color: 'rgba(255,255,255,0.7)' },
  card: { padding: Spacing.three, borderRadius: Spacing.three, gap: Spacing.two },
});
