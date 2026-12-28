import { StyleSheet, View } from 'react-native';

import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { BudgetStatus } from '@/lib/api';

export const statusColor: Record<BudgetStatus, string> = {
  ok: Brand.success,
  warning: Brand.warning,
  exceeded: Brand.danger,
};

export function ProgressBar({ ratio, status, height = 8 }: { ratio: number; status: BudgetStatus; height?: number }) {
  const theme = useTheme();
  const width = `${Math.min(ratio, 1) * 100}%` as const;
  return (
    <View
      style={[styles.track, { height, borderRadius: height / 2, backgroundColor: theme.backgroundSelected }]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}>
      <View style={[styles.fill, { width, borderRadius: height / 2, backgroundColor: statusColor[status] }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { width: '100%', overflow: 'hidden' },
  fill: { height: '100%' },
});
