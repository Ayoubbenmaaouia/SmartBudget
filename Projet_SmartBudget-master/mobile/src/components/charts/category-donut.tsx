import { StyleSheet, View } from 'react-native';
import { Pie, PolarChart } from 'victory-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import type { CategoryBreakdown } from '@/lib/api';
import { formatAmount } from '@/lib/format';

const MAX_SLICES = 5;
const OTHERS_COLOR = '#8B8D98';

/** Donut of spending per category (top 5 + "Autres") with its legend. */
export function CategoryDonut({ breakdown }: { breakdown: CategoryBreakdown }) {
  const top = breakdown.items.slice(0, MAX_SLICES);
  const rest = breakdown.items.slice(MAX_SLICES);
  const slices = top.map((i) => ({
    label: `${i.category.icon} ${i.category.name}`,
    value: i.total,
    color: i.category.color,
    share: i.share,
  }));
  if (rest.length) {
    slices.push({
      label: 'Autres',
      value: rest.reduce((sum, i) => sum + i.total, 0),
      color: OTHERS_COLOR,
      share: rest.reduce((sum, i) => sum + i.share, 0),
    });
  }

  return (
    <View style={styles.container}>
      <View style={styles.chart}>
        <PolarChart data={slices} labelKey="label" valueKey="value" colorKey="color">
          <Pie.Chart innerRadius="62%" />
        </PolarChart>
        <View style={styles.center} pointerEvents="none">
          <ThemedText type="small" themeColor="textSecondary">
            Total
          </ThemedText>
          <ThemedText type="smallBold">{formatAmount(breakdown.total)}</ThemedText>
        </View>
      </View>

      <View style={styles.legend}>
        {slices.map((s) => (
          <View key={s.label} style={styles.legendRow}>
            <View style={[styles.dot, { backgroundColor: s.color }]} />
            <ThemedText type="small" style={styles.legendLabel} numberOfLines={1}>
              {s.label}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {Math.round(s.share * 100)} %
            </ThemedText>
            <ThemedText type="smallBold" style={styles.legendAmount}>
              {formatAmount(s.value)}
            </ThemedText>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing.three },
  chart: { height: 200 },
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  legend: { gap: Spacing.two },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dot: { width: 10, height: 10, borderRadius: 5 },
  legendLabel: { flex: 1 },
  legendAmount: { minWidth: 90, textAlign: 'right' },
});
