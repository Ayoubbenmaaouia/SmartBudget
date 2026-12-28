import { router } from 'expo-router';
import { useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Logo } from '@/components/logo';
import { BudgetPreview, InsightsPreview, TransactionsPreview } from '@/components/onboarding-previews';
import { ThemedText } from '@/components/themed-text';
import { Brand, Spacing } from '@/constants/theme';
import { useOnboarding } from '@/context/onboarding';

const SLIDES = [
  {
    key: 'track',
    title: 'Suivez chaque dinar',
    text: 'Enregistrez vos revenus et vos dépenses en quelques secondes, classés par catégorie.',
    Preview: TransactionsPreview,
  },
  {
    key: 'budget',
    title: 'Gardez le contrôle',
    text: 'Fixez un budget par catégorie. SmartBudget vous alerte avant que vous ne le dépassiez.',
    Preview: BudgetPreview,
  },
  {
    key: 'insights',
    title: 'Anticipez avec l’IA',
    text: 'Catégorisation automatique, dépenses inhabituelles et prévisions pour mieux épargner.',
    Preview: InsightsPreview,
  },
];

export default function OnboardingScreen() {
  const { width } = useWindowDimensions();
  const { complete } = useOnboarding();
  const listRef = useRef<FlatList>(null);
  const [index, setIndex] = useState(0);
  const isLast = index === SLIDES.length - 1;

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    setIndex(Math.round(e.nativeEvent.contentOffset.x / width));

  const goTo = (i: number) => listRef.current?.scrollToIndex({ index: i, animated: true });

  // Leave the intro first, then remember it (the onboarding screen becomes unavailable).
  function finish(target: '/login' | '/register') {
    router.replace(target);
    complete();
  }

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.flex}>
        <View style={styles.header}>
          <View style={styles.brand}>
            <Logo size={36} />
            <ThemedText type="smallBold" style={styles.brandText}>
              SmartBudget
            </ThemedText>
          </View>
          {!isLast && (
            <Pressable hitSlop={12} onPress={() => goTo(SLIDES.length - 1)}>
              <ThemedText type="small" style={styles.muted}>
                Passer
              </ThemedText>
            </Pressable>
          )}
        </View>

        <FlatList
          ref={listRef}
          data={SLIDES}
          keyExtractor={(s) => s.key}
          horizontal
          pagingEnabled
          bounces={false}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onScroll}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          renderItem={({ item: { title, text, Preview } }) => (
            <View style={[styles.slide, { width }]}>
              <View style={styles.preview}>
                <Preview />
              </View>
              <View style={styles.copy}>
                <ThemedText type="subtitle" style={styles.title}>
                  {title}
                </ThemedText>
                <ThemedText style={[styles.muted, styles.center]}>{text}</ThemedText>
              </View>
            </View>
          )}
        />

        <View style={styles.footer}>
          <View style={styles.dots}>
            {SLIDES.map((s, i) => (
              <View key={s.key} style={[styles.dot, i === index && styles.dotActive]} />
            ))}
          </View>
          {isLast ? (
            <Button title="Commencer" onPress={() => finish('/register')} />
          ) : (
            <Button title="Suivant" onPress={() => goTo(index + 1)} />
          )}
          <Pressable hitSlop={8} onPress={() => finish('/login')} style={styles.secondary}>
            <ThemedText type="smallBold" style={styles.onBrand}>
              J’ai déjà un compte
            </ThemedText>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, backgroundColor: Brand.navy },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  brandText: { color: '#fff', fontSize: 18 },
  slide: { flex: 1, paddingHorizontal: Spacing.four, justifyContent: 'center', gap: Spacing.five },
  preview: { alignItems: 'center', maxWidth: 420, width: '100%', alignSelf: 'center' },
  copy: { gap: Spacing.two, alignItems: 'center' },
  title: { color: '#fff', textAlign: 'center', fontSize: 28, lineHeight: 36 },
  center: { textAlign: 'center' },
  muted: { color: 'rgba(255,255,255,0.7)' },
  onBrand: { color: '#fff' },
  footer: { paddingHorizontal: Spacing.four, paddingBottom: Spacing.three, gap: Spacing.three },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.two },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.3)' },
  dotActive: { width: 24, backgroundColor: Brand.green },
  secondary: { alignItems: 'center', paddingVertical: Spacing.two },
});
