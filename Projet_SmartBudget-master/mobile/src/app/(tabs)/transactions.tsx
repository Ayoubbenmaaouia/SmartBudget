import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormError } from '@/components/auth-screen';
import { MonthSwitcher } from '@/components/month-switcher';
import { SegmentedControl } from '@/components/segmented-control';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { TransactionRow } from '@/components/transaction-row';
import { BottomTabInset, Brand, MaxContentWidth, Spacing } from '@/constants/theme';
import { api, ApiError, type MonthSummary, type Transaction, type TransactionType } from '@/lib/api';
import { formatAmount, formatDayLabel, toMonthKey } from '@/lib/format';

type Filter = 'all' | TransactionType;

export default function TransactionsScreen() {
  const [month, setMonth] = useState(() => toMonthKey(new Date()));
  const [filter, setFilter] = useState<Filter>('all');
  const [transactions, setTransactions] = useState<Transaction[] | null>(null);
  const [summary, setSummary] = useState<MonthSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    () =>
      Promise.all([api.transactions.list({ month }), api.transactions.summary(month)])
        .then(([list, sum]) => {
          setTransactions(list);
          setSummary(sum);
          setError(null);
        })
        .catch((e) => setError(e instanceof ApiError ? e.message : String(e))),
    [month],
  );

  // Reload when the tab gets focus (e.g. after adding / editing in the modal) and when the month changes.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const changeMonth = (m: string) => {
    setTransactions(null);
    setMonth(m);
  };

  const onRefresh = () => {
    setRefreshing(true);
    load().finally(() => setRefreshing(false));
  };

  const sections = useMemo(() => {
    const visible = (transactions ?? []).filter((t) => filter === 'all' || t.type === filter);
    const byDay = new Map<string, Transaction[]>();
    for (const t of visible) byDay.set(t.date, [...(byDay.get(t.date) ?? []), t]);
    return [...byDay].map(([date, data]) => ({ title: formatDayLabel(date), data }));
  }, [transactions, filter]);

  const header = (
    <View style={styles.header}>
      <ThemedText type="subtitle">Transactions</ThemedText>
      <MonthSwitcher month={month} onChange={changeMonth} />
      {summary && (
        <ThemedView type="backgroundElement" style={styles.summary}>
          <SummaryItem label="Revenus" value={formatAmount(summary.income)} color={Brand.success} />
          <SummaryItem label="Dépenses" value={formatAmount(summary.expense)} />
          <SummaryItem
            label="Solde"
            value={formatAmount(summary.balance)}
            color={summary.balance < 0 ? Brand.danger : undefined}
          />
        </ThemedView>
      )}
      <SegmentedControl
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: 'Tout' },
          { value: 'expense', label: 'Dépenses' },
          { value: 'income', label: 'Revenus' },
        ]}
      />
      <FormError message={error} />
    </View>
  );

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView edges={['top']} style={styles.flex}>
        <SectionList
          sections={sections}
          keyExtractor={(t) => String(t.id)}
          ListHeaderComponent={header}
          renderSectionHeader={({ section }) => (
            <ThemedView>
              <ThemedText type="small" themeColor="textSecondary" style={styles.sectionTitle}>
                {section.title}
              </ThemedText>
            </ThemedView>
          )}
          renderItem={({ item }) => (
            <TransactionRow transaction={item} onPress={() => router.push(`/transaction/${item.id}`)} />
          )}
          ListEmptyComponent={
            transactions === null && !error ? (
              <ActivityIndicator style={styles.empty} />
            ) : (
              <ThemedText themeColor="textSecondary" style={[styles.empty, styles.emptyText]}>
                Aucune transaction ce mois-ci.{'\n'}Appuyez sur + pour en ajouter une, ou sur 📷 pour scanner un ticket.
              </ThemedText>
            )
          }
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={styles.list}
          stickySectionHeadersEnabled
        />
      </SafeAreaView>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Scanner un ticket de caisse"
        onPress={() => router.push('/transaction/scan')}
        style={({ pressed }) => [styles.fabSecondary, pressed && { opacity: 0.8 }]}>
        <ThemedText style={styles.fabSecondaryLabel}>📷</ThemedText>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ajouter une transaction"
        onPress={() =>
          router.push({ pathname: '/transaction/new', params: filter === 'income' ? { type: 'income' } : {} })
        }
        style={({ pressed }) => [styles.fab, pressed && { opacity: 0.8 }]}>
        <ThemedText style={styles.fabLabel}>+</ThemedText>
      </Pressable>
    </ThemedView>
  );
}

function SummaryItem({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.summaryItem}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="smallBold" style={color ? { color } : undefined} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: {
    paddingHorizontal: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.six + Spacing.four,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  header: { gap: Spacing.three, paddingTop: Spacing.four, paddingBottom: Spacing.two },
  summary: { flexDirection: 'row', padding: Spacing.three, borderRadius: Spacing.three, gap: Spacing.two },
  summaryItem: { flex: 1, gap: Spacing.half },
  sectionTitle: { paddingTop: Spacing.three, paddingBottom: Spacing.one },
  empty: { marginTop: Spacing.five },
  emptyText: { textAlign: 'center' },
  fab: {
    position: 'absolute',
    right: Spacing.four,
    bottom: BottomTabInset + Spacing.five,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Brand.green,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  fabSecondary: {
    position: 'absolute',
    right: Spacing.four + 6,
    bottom: BottomTabInset + Spacing.five + 56 + Spacing.three,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Brand.navy,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  fabSecondaryLabel: { fontSize: 20, lineHeight: 26 },
  fabLabel: { color: Brand.navy, fontSize: 30, lineHeight: 34, fontWeight: '600' },
});
