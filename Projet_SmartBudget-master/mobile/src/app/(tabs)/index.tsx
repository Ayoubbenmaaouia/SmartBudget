import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormError } from '@/components/auth-screen';
import { Card } from '@/components/card';
import { CategoryDonut } from '@/components/charts/category-donut';
import { MonthlyBars } from '@/components/charts/monthly-bars';
import { statusColor } from '@/components/progress-bar';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { TransactionRow } from '@/components/transaction-row';
import { BottomTabInset, Brand, MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import {
  api,
  ApiError,
  type Anomalies,
  type BudgetItem,
  type CategoryBreakdown,
  type MonthlyTrend,
  type MonthSummary,
  type Transaction,
} from '@/lib/api';
import { formatAmount, formatMonth, toMonthKey } from '@/lib/format';

type Dashboard = {
  summary: MonthSummary;
  alerts: BudgetItem[];
  anomalies: Anomalies;
  breakdown: CategoryBreakdown;
  trend: MonthlyTrend;
  recent: Transaction[];
};

export default function DashboardScreen() {
  const { user } = useAuth();
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    const month = toMonthKey(new Date());
    return Promise.all([
      api.transactions.summary(month),
      api.budgets.overview(month),
      api.stats.byCategory(month),
      api.stats.monthly(month, 6),
      api.transactions.list({ limit: 5 }),
      // Alerts are a bonus: the dashboard still loads if this request fails
      api.stats
        .anomalies(month)
        .catch((): Anomalies => ({ month, unusual_expenses: [], category_spikes: [] })),
    ])
      .then(([summary, budgets, breakdown, trend, recent, anomalies]) => {
        setData({
          summary,
          alerts: budgets.items.filter((b) => b.status !== 'ok'),
          anomalies,
          breakdown,
          trend,
          recent,
        });
        setError(null);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : String(e)));
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    load().finally(() => setRefreshing(false));
  };

  const firstName = user?.full_name.split(' ')[0] ?? '';

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView edges={['top']} style={styles.flex}>
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
          <View>
            <ThemedText type="subtitle">Bonjour {firstName} 👋</ThemedText>
            <ThemedText themeColor="textSecondary">{formatMonth(toMonthKey(new Date()))}</ThemedText>
          </View>

          <FormError message={error} />
          {data === null ? (
            !error && <ActivityIndicator style={styles.loader} />
          ) : (
            <>
              <BalanceCard summary={data.summary} trend={data.trend} />
              <Alerts budgets={data.alerts} anomalies={data.anomalies} />

              <Card title="Répartition des dépenses">
                {data.breakdown.items.length ? (
                  <CategoryDonut breakdown={data.breakdown} />
                ) : (
                  <EmptyHint text="Aucune dépense ce mois-ci." />
                )}
              </Card>

              <Card title="Évolution sur 6 mois">
                {data.trend.months.some((m) => m.income || m.expense) ? (
                  <MonthlyBars trend={data.trend} />
                ) : (
                  <EmptyHint text="Pas encore assez de données." />
                )}
              </Card>

              <Card
                title="Dernières transactions"
                action={
                  <Link href="/transactions">
                    <ThemedText type="linkPrimary">Tout voir</ThemedText>
                  </Link>
                }>
                {data.recent.length ? (
                  <View>
                    {data.recent.map((t) => (
                      <TransactionRow key={t.id} transaction={t} onPress={() => router.push(`/transaction/${t.id}`)} />
                    ))}
                  </View>
                ) : (
                  <Pressable onPress={() => router.push('/transaction/new')}>
                    <ThemedText type="linkPrimary">+ Ajouter votre première transaction</ThemedText>
                  </Pressable>
                )}
              </Card>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

function BalanceCard({ summary, trend }: { summary: MonthSummary; trend: MonthlyTrend }) {
  // Compare this month's spending with the previous month.
  const previous = trend.months.at(-2)?.expense ?? 0;
  const change = previous > 0 ? (summary.expense - previous) / previous : null;

  return (
    <View style={styles.balance}>
      <ThemedText type="small" style={styles.onBrandMuted}>
        Solde du mois
      </ThemedText>
      <ThemedText style={styles.balanceValue} numberOfLines={1} adjustsFontSizeToFit>
        {formatAmount(summary.balance)}
      </ThemedText>
      <View style={styles.balanceRow}>
        <View style={styles.flex}>
          <ThemedText type="small" style={styles.onBrandMuted}>
            Revenus
          </ThemedText>
          <ThemedText type="smallBold" style={{ color: Brand.green }}>
            {formatAmount(summary.income)}
          </ThemedText>
        </View>
        <View style={styles.flex}>
          <ThemedText type="small" style={styles.onBrandMuted}>
            Dépenses
          </ThemedText>
          <ThemedText type="smallBold" style={styles.onBrand}>
            {formatAmount(summary.expense)}
          </ThemedText>
        </View>
      </View>
      {change !== null && (
        <ThemedText type="small" style={styles.onBrandMuted}>
          {change > 0 ? '▲' : '▼'} {Math.abs(Math.round(change * 100))} % de dépenses par rapport au mois dernier
        </ThemedText>
      )}
    </View>
  );
}

/** US4 budget alerts + US7 unusual spending, most serious first. Hidden when there is nothing to say. */
function Alerts({ budgets, anomalies }: { budgets: BudgetItem[]; anomalies: Anomalies }) {
  const { unusual_expenses: unusual, category_spikes: spikes } = anomalies;
  if (!budgets.length && !unusual.length && !spikes.length) return null;
  const exceeded = budgets.filter((b) => b.status === 'exceeded');
  const warning = budgets.filter((b) => b.status === 'warning');

  return (
    <Card title="Alertes" action={budgets.length ? <Link href="/budget"><ThemedText type="linkPrimary">Budgets</ThemedText></Link> : undefined}>
      {exceeded.map((a) => (
        <AlertLine key={`b${a.category.id}`} color={statusColor.exceeded}>
          {`${a.category.icon} ${a.category.name} : budget dépassé de ${formatAmount(-a.remaining)}`}
        </AlertLine>
      ))}
      {unusual.map((u) => (
        <AlertLine
          key={`u${u.transaction.id}`}
          color={Brand.danger}
          onPress={() => router.push(`/transaction/${u.transaction.id}`)}>
          {`⚠️ Dépense inhabituelle : ${formatAmount(u.transaction.amount)} en ${u.transaction.category.icon} ${u.transaction.category.name}` +
            `${u.transaction.description ? ` (${u.transaction.description})` : ''}, le ${formatDay(u.transaction.date)}` +
            ` : ${formatRatio(u.ratio)} plus que d’habitude (${formatAmount(u.usual_amount)} en moyenne)`}
        </AlertLine>
      ))}
      {spikes.map((s) => (
        <AlertLine key={`s${s.category.id}`} color={statusColor.warning}>
          {`📈 ${s.category.icon} ${s.category.name} : ${formatAmount(s.total)} ce mois-ci, ` +
            `+${Math.round((s.ratio - 1) * 100)} % par rapport à votre moyenne (${formatAmount(s.usual_total)} / mois)`}
        </AlertLine>
      ))}
      {warning.map((a) => (
        <AlertLine key={`b${a.category.id}`} color={statusColor.warning}>
          {`${a.category.icon} ${a.category.name} : ${Math.round(a.ratio * 100)} % du budget utilisé`}
        </AlertLine>
      ))}
    </Card>
  );
}

function AlertLine({ color, onPress, children }: { color: string; onPress?: () => void; children: string }) {
  const content = (
    <View style={styles.alert}>
      <View style={[styles.alertBar, { backgroundColor: color }]} />
      <ThemedText type="small" style={styles.flex}>
        {children}
      </ThemedText>
      {onPress ? <ThemedText themeColor="textSecondary">›</ThemedText> : null}
    </View>
  );
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button">
      {content}
    </Pressable>
  ) : (
    content
  );
}

function formatRatio(ratio: number): string {
  return `${ratio.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}×`;
}

function formatDay(iso: string): string {
  const [, month, day] = iso.split('-');
  return `${day}/${month}`;
}

function EmptyHint({ text }: { text: string }) {
  return (
    <ThemedText type="small" themeColor="textSecondary">
      {text}
    </ThemedText>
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
  balance: { backgroundColor: Brand.navy, borderRadius: Spacing.three, padding: Spacing.four, gap: Spacing.two },
  balanceValue: { color: '#fff', fontSize: 36, lineHeight: 44, fontWeight: '700' },
  balanceRow: { flexDirection: 'row', gap: Spacing.three },
  onBrand: { color: '#fff' },
  onBrandMuted: { color: 'rgba(255,255,255,0.7)' },
  alert: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  alertBar: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
});
