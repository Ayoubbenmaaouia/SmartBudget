import { Pressable, StyleSheet, View } from 'react-native';

import { ProgressBar, statusColor } from '@/components/progress-bar';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import type { BudgetItem } from '@/lib/api';
import { formatAmount } from '@/lib/format';

export function BudgetRow({ item, onPress }: { item: BudgetItem; onPress: () => void }) {
  const { category, amount, spent, remaining, ratio, status } = item;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
      <View style={styles.top}>
        <View style={[styles.icon, { backgroundColor: `${category.color}33` }]}>
          <ThemedText style={styles.emoji}>{category.icon}</ThemedText>
        </View>
        <View style={styles.text}>
          <ThemedText type="smallBold">{category.name}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {formatAmount(spent)} / {formatAmount(amount)}
          </ThemedText>
        </View>
        <View style={styles.right}>
          <ThemedText type="smallBold" style={status !== 'ok' ? { color: statusColor[status] } : undefined}>
            {Math.round(ratio * 100)} %
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {remaining >= 0 ? `Reste ${formatAmount(remaining)}` : `Dépassé de ${formatAmount(-remaining)}`}
          </ThemedText>
        </View>
      </View>
      <ProgressBar ratio={ratio} status={status} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { gap: Spacing.two, paddingVertical: Spacing.three },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 20, lineHeight: 24 },
  text: { flex: 1 },
  right: { alignItems: 'flex-end' },
});
