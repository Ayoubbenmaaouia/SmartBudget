import { matchFont } from '@shopify/react-native-skia';
import { Platform, StyleSheet, View } from 'react-native';
import { BarGroup, CartesianChart } from 'victory-native';

import { ThemedText } from '@/components/themed-text';
import { Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { MonthlyTrend } from '@/lib/api';
import { formatCompact, formatShortMonth } from '@/lib/format';

// System font: no font file to bundle.
const font = matchFont({ fontFamily: Platform.select({ ios: 'Helvetica', default: 'sans-serif' }), fontSize: 11 });

const EXPENSE_COLOR = '#FF8A4C';

/** Income vs expense per month (grouped bars). */
export function MonthlyBars({ trend }: { trend: MonthlyTrend }) {
  const theme = useTheme();
  const data = trend.months.map((m) => ({
    label: formatShortMonth(m.month),
    income: m.income,
    expense: m.expense,
  }));

  return (
    <View style={styles.container}>
      <View style={styles.chart}>
        <CartesianChart
          data={data}
          xKey="label"
          yKeys={['income', 'expense']}
          domain={{ y: [0] }}
          domainPadding={{ left: 24, right: 24, top: 12 }}
          xAxis={{ font, labelColor: theme.textSecondary, lineWidth: 0 }}
          yAxis={[
            {
              font,
              labelColor: theme.textSecondary,
              tickCount: 4,
              lineColor: theme.backgroundSelected,
              formatYLabel: (v) => formatCompact(Number(v)),
            },
          ]}
          frame={{ lineWidth: 0 }}>
          {({ points, chartBounds }) => (
            <BarGroup chartBounds={chartBounds} betweenGroupPadding={0.35} withinGroupPadding={0.1} roundedCorners={{ topLeft: 4, topRight: 4 }}>
              <BarGroup.Bar points={points.income} color={Brand.success} />
              <BarGroup.Bar points={points.expense} color={EXPENSE_COLOR} />
            </BarGroup>
          )}
        </CartesianChart>
      </View>
      <View style={styles.legend}>
        <LegendItem color={Brand.success} label="Revenus" />
        <LegendItem color={EXPENSE_COLOR} label="Dépenses" />
      </View>
    </View>
  );
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing.two },
  chart: { height: 200 },
  legend: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.four },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
