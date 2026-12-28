import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormError } from '@/components/auth-screen';
import { BudgetRow } from '@/components/budget-row';
import { Button } from '@/components/button';
import { MonthSwitcher } from '@/components/month-switcher';
import { ProgressBar } from '@/components/progress-bar';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, Brand, MaxContentWidth, Spacing } from '@/constants/theme';
import { api, ApiError, type BudgetOverview, type BudgetStatus } from '@/lib/api';
import { formatAmount, toMonthKey } from '@/lib/format';

export default function BudgetScreen() {
  const [month, setMonth] = useState(() => toMonthKey(new Date()));
  const [overview, setOverview] = useState<BudgetOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    () =>
      api.budgets
        .overview(month)
        .then((o) => {
          setOverview(o);
          setError(null);
        })
        .catch((e) => setError(e instanceof ApiError ? e.message : String(e))),
    [month],
  );

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const changeMonth = (m: string) => {
    setOverview(null);
    setMonth(m);
  };

  const onRefresh = () => {
    setRefreshing(true);
    load().finally(() => setRefreshing(false));
  };

  const editBudget = (categoryId?: number) =>
    router.push({ pathname: '/budget/edit', params: categoryId ? { categoryId: String(categoryId) } : {} });

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView edges={['top']} style={styles.flex}>
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
          <ThemedText type="subtitle">Budget</ThemedText>
          <MonthSwitcher month={month} onChange={changeMonth} />
          <FormError message={error} />

          {overview === null ? (
            !error && <ActivityIndicator style={styles.loader} />
          ) : overview.items.length === 0 ? (
            <ThemedView type="backgroundElement" style={styles.card}>
              <ThemedText type="smallBold">Aucun budget défini</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Fixez une limite mensuelle par catégorie (ex. Alimentation : 400 DT). SmartBudget compare chaque mois
                le prévu et le réel et vous signale les dépassements.
              </ThemedText>
            </ThemedView>
          ) : (
            <>
              <TotalCard overview={overview} />
              <View>
                {overview.items.map((item) => (
                  <BudgetRow key={item.category.id} item={item} onPress={() => editBudget(item.category.id)} />
                ))}
              </View>
            </>
          )}

          {overview && overview.unbudgeted_spent > 0 && (
            <ThemedText type="small" themeColor="textSecondary">
              Dépenses hors budget ce mois-ci : {formatAmount(overview.unbudgeted_spent)}
            </ThemedText>
          )}

          <Button title="+ Définir un budget" variant="secondary" onPress={() => editBudget()} />
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

function TotalCard({ overview }: { overview: BudgetOverview }) {
  const { total_budget, total_spent } = overview;
  const ratio = total_budget > 0 ? total_spent / total_budget : 0;
  const status: BudgetStatus = ratio > 1 ? 'exceeded' : ratio >= 0.8 ? 'warning' : 'ok';
  const remaining = total_budget - total_spent;

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="small" themeColor="textSecondary">
        Dépensé sur les catégories budgétées
      </ThemedText>
      <ThemedText type="subtitle" style={styles.total}>
        {formatAmount(total_spent)}
        <ThemedText themeColor="textSecondary"> / {formatAmount(total_budget)}</ThemedText>
      </ThemedText>
      <ProgressBar ratio={ratio} status={status} height={10} />
      <ThemedText type="small" style={remaining < 0 ? { color: Brand.danger } : undefined}>
        {remaining >= 0 ? `Il vous reste ${formatAmount(remaining)}` : `Budget dépassé de ${formatAmount(-remaining)}`}
      </ThemedText>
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
  card: { padding: Spacing.three, borderRadius: Spacing.three, gap: Spacing.two },
  total: { fontSize: 26, lineHeight: 34 },
});
