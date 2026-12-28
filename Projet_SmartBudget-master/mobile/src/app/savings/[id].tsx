import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormError } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { ProgressBar } from '@/components/progress-bar';
import { goalBarStatus, goalStatusColor, goalStatusText } from '@/components/savings-goal-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api, ApiError, type Contribution, type SavingsGoalDetail } from '@/lib/api';
import { formatAmount, formatDayLabel, parseAmount } from '@/lib/format';

/** A savings goal: progress, advice, put money aside / take it back, history of contributions. */
export default function SavingsGoalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const goalId = Number(id);
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  const [goal, setGoal] = useState<SavingsGoalDetail | null>(null);
  const [capacity, setCapacity] = useState<number | null>(null);
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<'add' | 'withdraw' | null>(null);

  const load = useCallback(() => {
    Promise.all([api.savings.get(goalId), api.savings.overview()])
      .then(([g, o]) => {
        setGoal(g);
        setCapacity(o.monthly_capacity);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : String(e)));
  }, [goalId]);

  // Reload when coming back from the edit screen
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function contribute(kind: 'add' | 'withdraw') {
    const value = parseAmount(amount);
    if (value === null) return setError('Montant invalide (ex. 150).');
    setError(null);
    setSaving(kind);
    try {
      setGoal(await api.savings.contribute(goalId, kind === 'add' ? value : -value));
      setAmount('');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setSaving(null);
    }
  }

  function confirmRemove(c: Contribution) {
    Alert.alert('Supprimer ce versement ?', `${formatAmount(c.amount, { sign: true })} du ${formatDayLabel(c.date)}`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: () =>
          api.savings
            .removeContribution(goalId, c.id)
            .then(setGoal)
            .catch((e) => Alert.alert('Erreur', e instanceof ApiError ? e.message : String(e))),
      },
    ]);
  }

  if (!goal) {
    return (
      <ThemedView style={styles.center}>{error ? <FormError message={error} /> : <ActivityIndicator />}</ThemedView>
    );
  }

  const needed = goal.monthly_needed;
  const feasible = needed !== null && capacity !== null ? needed <= capacity : null;

  return (
    <ThemedView style={styles.flex}>
      <Stack.Screen
        options={{
          title: goal.name,
          headerRight: () => (
            <Pressable onPress={() => router.push({ pathname: '/savings/edit', params: { id: String(goal.id) } })} hitSlop={8}>
              <ThemedText type="linkPrimary">Modifier</ThemedText>
            </Pressable>
          ),
        }}
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.four }]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets>
        <View style={styles.hero}>
          <ThemedText style={styles.icon}>{goal.icon}</ThemedText>
          <ThemedText style={styles.saved}>{formatAmount(goal.saved)}</ThemedText>
          <ThemedText themeColor="textSecondary">sur {formatAmount(goal.target_amount)}</ThemedText>
        </View>
        <ProgressBar ratio={goal.ratio} status={goalBarStatus[goal.status]} height={14} />
        <ThemedText type="smallBold" style={{ color: goalStatusColor[goal.status], textAlign: 'center' }}>
          {Math.round(goal.ratio * 100)} % · {goalStatusText(goal)}
        </ThemedText>

        {goal.status !== 'reached' && (
          <ThemedView type="backgroundElement" style={styles.card}>
            {goal.status === 'late' && goal.expected_saved !== null && (
              <ThemedText type="small">
                À un rythme régulier, vous auriez {formatAmount(goal.expected_saved)} aujourd’hui.
              </ThemedText>
            )}
            {needed !== null && (
              <ThemedText type="small">
                Il reste {formatAmount(goal.remaining)} en {goal.months_left} mois : {formatAmount(needed)} / mois.
              </ThemedText>
            )}
            {feasible !== null && capacity !== null && (
              <ThemedText type="small" style={{ color: feasible ? Brand.success : Brand.danger }}>
                {feasible
                  ? `✅ Faisable : vous économisez en moyenne ${formatAmount(capacity)} / mois.`
                  : `⚠️ C’est plus que ce que vous économisez en moyenne (${formatAmount(Math.max(capacity, 0))} / mois) : réduisez une dépense ou repoussez la date.`}
              </ThemedText>
            )}
            {goal.deadline === null && (
              <ThemedText type="small" themeColor="textSecondary">
                Ajoutez une date limite pour savoir combien mettre de côté chaque mois.
              </ThemedText>
            )}
          </ThemedView>
        )}

        <View style={styles.section}>
          <ThemedText type="smallBold">Mettre de côté</ThemedText>
          <View style={styles.amountRow}>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              placeholder="0"
              placeholderTextColor={theme.textSecondary}
              keyboardType="decimal-pad"
              style={[styles.amountInput, { color: theme.text }]}
              accessibilityLabel="Montant du versement"
            />
            <ThemedText type="subtitle">DT</ThemedText>
          </View>
          <FormError message={error} />
          <View style={styles.buttons}>
            <View style={styles.flex}>
              <Button title="Ajouter" onPress={() => contribute('add')} loading={saving === 'add'} />
            </View>
            {goal.saved > 0 && (
              <View style={styles.flex}>
                <Button title="Retirer" variant="secondary" onPress={() => contribute('withdraw')} loading={saving === 'withdraw'} />
              </View>
            )}
          </View>
        </View>

        <View style={styles.section}>
          <ThemedText type="smallBold">Historique</ThemedText>
          {goal.contributions.length === 0 ? (
            <ThemedText type="small" themeColor="textSecondary">
              Aucun versement pour l’instant.
            </ThemedText>
          ) : (
            goal.contributions.map((c) => (
              <Pressable key={c.id} onLongPress={() => confirmRemove(c)} style={styles.row} accessibilityHint="Appui long pour supprimer">
                <View style={styles.flex}>
                  <ThemedText type="small">{formatDayLabel(c.date)}</ThemedText>
                  {c.note ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      {c.note}
                    </ThemedText>
                  ) : null}
                </View>
                <ThemedText type="smallBold" style={{ color: c.amount > 0 ? Brand.success : Brand.danger }}>
                  {formatAmount(c.amount, { sign: true })}
                </ThemedText>
              </Pressable>
            ))
          )}
          {goal.contributions.length > 0 && (
            <ThemedText type="small" themeColor="textSecondary">
              Appui long sur un versement pour le supprimer.
            </ThemedText>
          )}
        </View>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  content: { padding: Spacing.four, gap: Spacing.three },
  hero: { alignItems: 'center', gap: Spacing.one },
  icon: { fontSize: 48, lineHeight: 60 },
  saved: { fontSize: 36, lineHeight: 44, fontWeight: '700' },
  card: { padding: Spacing.three, borderRadius: Spacing.three, gap: Spacing.two },
  section: { gap: Spacing.two },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: Spacing.two },
  amountInput: { fontSize: 40, fontWeight: '600', minWidth: 60, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.two, gap: Spacing.two },
});
