import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, StyleSheet } from 'react-native';

import { Logo } from '@/components/logo';
import { ThemedText } from '@/components/themed-text';
import { Brand, Spacing } from '@/constants/theme';

/** Branded loading screen shown while the session is restored (Expo Go can't show the native splash). */
export function BrandSplash() {
  const [opacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(opacity, { toValue: 1, duration: 300, useNativeDriver: true }).start();
  }, [opacity]);

  return (
    <Animated.View style={[styles.container, { opacity }]}>
      <Logo size={120} />
      <ThemedText type="subtitle" style={styles.title}>
        SmartBudget
      </ThemedText>
      <ActivityIndicator color={Brand.green} style={styles.spinner} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Brand.navy, alignItems: 'center', justifyContent: 'center', gap: Spacing.two },
  title: { color: '#fff' },
  spinner: { marginTop: Spacing.four },
});
