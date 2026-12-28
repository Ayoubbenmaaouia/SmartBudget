import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Brand, Spacing } from '@/constants/theme';
import type { Transaction } from '@/lib/api';
import { formatAmount } from '@/lib/format';

export function TransactionRow({ transaction, onPress }: { transaction: Transaction; onPress: () => void }) {
  const { category, description, amount, type } = transaction;
  const signed = type === 'expense' ? -amount : amount;

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
      <View style={[styles.icon, { backgroundColor: `${category.color}33` }]}>
        <ThemedText style={styles.emoji}>{category.icon}</ThemedText>
      </View>
      <View style={styles.text}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {description || category.name}
        </ThemedText>
        {description ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {category.name}
          </ThemedText>
        ) : null}
      </View>
      <ThemedText type="smallBold" style={type === 'income' ? { color: Brand.success } : undefined}>
        {formatAmount(signed, { sign: true })}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 20, lineHeight: 24 },
  text: { flex: 1 },
});
