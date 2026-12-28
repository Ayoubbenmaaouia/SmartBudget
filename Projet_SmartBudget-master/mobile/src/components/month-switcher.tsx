import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { addMonths, formatMonth, toMonthKey } from '@/lib/format';

export function MonthSwitcher({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  const isCurrent = month === toMonthKey(new Date());
  return (
    <View style={styles.row}>
      <Pressable hitSlop={12} onPress={() => onChange(addMonths(month, -1))} accessibilityLabel="Mois précédent">
        <ThemedText type="subtitle">‹</ThemedText>
      </Pressable>
      <ThemedText type="smallBold" style={styles.label}>
        {formatMonth(month)}
      </ThemedText>
      <Pressable
        hitSlop={12}
        disabled={isCurrent}
        onPress={() => onChange(addMonths(month, 1))}
        accessibilityLabel="Mois suivant"
        style={{ opacity: isCurrent ? 0.25 : 1 }}>
        <ThemedText type="subtitle">›</ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontSize: 17 },
});
