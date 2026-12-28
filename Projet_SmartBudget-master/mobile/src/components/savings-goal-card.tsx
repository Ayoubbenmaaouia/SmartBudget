import { Pressable, StyleSheet, View } from 'react-native';

import { ProgressBar } from '@/components/progress-bar';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand, Spacing } from '@/constants/theme';
import type { BudgetStatus, GoalStatus, SavingsGoal } from '@/lib/api';
import { formatAmount, formatDate } from '@/lib/format';

/** Progress bar colour: green when fine, yellow when late, red when the deadline has passed. */
export const goalBarStatus: Record<GoalStatus, BudgetStatus> = {
  reached: 'ok',
  on_track: 'ok',
  no_deadline: 'ok',
  late: 'warning',
  overdue: 'exceeded',
};

export const goalStatusColor: Record<GoalStatus, string> = {
  reached: Brand.success,
  on_track: Brand.success,
  no_deadline: Brand.success,
  late: Brand.warning,
  overdue: Brand.danger,
};

/** One sentence: where the goal stands and what to do. */
export function goalStatusText(goal: SavingsGoal): string {
  const perMonth = goal.monthly_needed !== null ? `${formatAmount(goal.monthly_needed)} / mois` : '';
  switch (goal.status) {
    case 'reached':
      return '🎉 Objectif atteint !';
    case 'on_track':
      return `✅ En bonne voie : ${perMonth} jusqu’au ${formatDate(goal.deadline!)}`;
    case 'late':
      return `⏳ En retard : mettez ${perMonth} de côté pour finir le ${formatDate(goal.deadline!)}`;
    case 'overdue':
      return `⚠️ Date limite dépassée, il manque ${formatAmount(goal.remaining)}`;
    default:
      return `Il reste ${formatAmount(goal.remaining)} à épargner`;
  }
}

export function SavingsGoalCard({ goal, onPress }: { goal: SavingsGoal; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Objectif ${goal.name}`}>
      <ThemedView type="backgroundElement" style={styles.card}>
        <View style={styles.header}>
          <ThemedText style={styles.icon}>{goal.icon}</ThemedText>
          <View style={styles.flex}>
            <ThemedText type="smallBold" numberOfLines={1}>
              {goal.name}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {formatAmount(goal.saved)} / {formatAmount(goal.target_amount)}
            </ThemedText>
          </View>
          <ThemedText type="smallBold" style={{ color: goalStatusColor[goal.status] }}>
            {Math.round(goal.ratio * 100)} %
          </ThemedText>
        </View>
        <ProgressBar ratio={goal.ratio} status={goalBarStatus[goal.status]} height={10} />
        <ThemedText type="small">{goalStatusText(goal)}</ThemedText>
      </ThemedView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { padding: Spacing.three, borderRadius: Spacing.three, gap: Spacing.two },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  icon: { fontSize: 28, lineHeight: 36 },
});
