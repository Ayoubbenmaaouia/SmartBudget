/**
 * Small "app screenshots" built from real UI pieces, used as onboarding illustrations.
 * Data is fake and only for display.
 */
import { StyleSheet, View } from 'react-native';

import { ProgressBar } from '@/components/progress-bar';
import { ThemedText } from '@/components/themed-text';
import { Brand, Spacing } from '@/constants/theme';

const CARD_BG = '#FFFFFF';
const TEXT = Brand.navy;
const MUTED = '#60646C';

function PreviewCard({ children }: { children: React.ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

function Row({ icon, color, title, subtitle, amount, positive }: {
  icon: string; color: string; title: string; subtitle: string; amount: string; positive?: boolean;
}) {
  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: `${color}33` }]}>
        <ThemedText style={styles.emoji}>{icon}</ThemedText>
      </View>
      <View style={styles.flex}>
        <ThemedText type="smallBold" style={{ color: TEXT }}>{title}</ThemedText>
        <ThemedText type="small" style={{ color: MUTED }}>{subtitle}</ThemedText>
      </View>
      <ThemedText type="smallBold" style={{ color: positive ? Brand.success : TEXT }}>{amount}</ThemedText>
    </View>
  );
}

export function TransactionsPreview() {
  return (
    <PreviewCard>
      <Row icon="💼" color={Brand.green} title="Salaire" subtitle="Revenu" amount="+1 500 DT" positive />
      <Row icon="🛒" color={Brand.green} title="Carrefour" subtitle="Alimentation" amount="−87 DT" />
      <Row icon="🚌" color="#4C9AFF" title="Bus" subtitle="Transport" amount="−1,5 DT" />
      <Row icon="🍽️" color="#FF8A4C" title="Pizzeria" subtitle="Restaurants" amount="−24 DT" />
    </PreviewCard>
  );
}

function BudgetLine({ icon, name, spent, total, status }: {
  icon: string; name: string; spent: number; total: number; status: 'ok' | 'warning' | 'exceeded';
}) {
  return (
    <View style={styles.budget}>
      <View style={styles.budgetTop}>
        <ThemedText type="smallBold" style={{ color: TEXT }}>{icon} {name}</ThemedText>
        <ThemedText type="small" style={{ color: MUTED }}>{spent} / {total} DT</ThemedText>
      </View>
      <ProgressBar ratio={spent / total} status={status} />
    </View>
  );
}

export function BudgetPreview() {
  return (
    <PreviewCard>
      <BudgetLine icon="🛒" name="Alimentation" spent={240} total={400} status="ok" />
      <BudgetLine icon="🚌" name="Transport" spent={70} total={80} status="warning" />
      <BudgetLine icon="🍽️" name="Restaurants" spent={130} total={100} status="exceeded" />
      <View style={styles.alert}>
        <ThemedText type="small" style={{ color: TEXT }}>
          🚨 Restaurants : budget dépassé de 30 DT
        </ThemedText>
      </View>
    </PreviewCard>
  );
}

export function InsightsPreview() {
  return (
    <PreviewCard>
      <View style={styles.insight}>
        <ThemedText type="small" style={{ color: MUTED }}>Catégorisation automatique</ThemedText>
        <ThemedText type="smallBold" style={{ color: TEXT }}>« Carrefour 87 DT » → 🛒 Alimentation</ThemedText>
      </View>
      <View style={styles.insight}>
        <ThemedText type="small" style={{ color: MUTED }}>Dépense inhabituelle</ThemedText>
        <ThemedText type="smallBold" style={{ color: TEXT }}>🍽️ Restaurants : +45 % vs moyenne</ThemedText>
      </View>
      <View style={styles.insight}>
        <ThemedText type="small" style={{ color: MUTED }}>Prévision</ThemedText>
        <ThemedText type="smallBold" style={{ color: TEXT }}>Dépenses estimées : 1 240 DT en novembre</ThemedText>
      </View>
    </PreviewCard>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: {
    backgroundColor: CARD_BG,
    borderRadius: Spacing.four,
    padding: Spacing.three,
    gap: Spacing.two,
    width: '100%',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.one },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 18, lineHeight: 22 },
  budget: { gap: Spacing.one, paddingVertical: Spacing.one },
  budgetTop: { flexDirection: 'row', justifyContent: 'space-between' },
  alert: { backgroundColor: '#FDECEC', borderRadius: Spacing.two, padding: Spacing.two, marginTop: Spacing.one },
  insight: { backgroundColor: '#F0F0F3', borderRadius: Spacing.two, padding: Spacing.two + 2, gap: Spacing.half },
});
