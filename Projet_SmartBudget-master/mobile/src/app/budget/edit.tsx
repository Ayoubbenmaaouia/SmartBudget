import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormError } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand, Spacing } from '@/constants/theme';
import { useCategories } from '@/hooks/use-categories';
import { useTheme } from '@/hooks/use-theme';
import { api, ApiError, type BudgetItem } from '@/lib/api';
import { parseAmount } from '@/lib/format';

const toInput = (n: number) => String(n).replace('.', ',');

/** Create or edit the monthly budget of an expense category (`?categoryId=` to edit one). */
export default function EditBudgetScreen() {
  const params = useLocalSearchParams<{ categoryId?: string }>();
  const editing = params.categoryId ? Number(params.categoryId) : null;

  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { categories } = useCategories();
  const expenseCategories = categories.filter((c) => c.type === 'expense');

  const [existing, setExisting] = useState<BudgetItem[]>([]);
  const [categoryId, setCategoryId] = useState<number | null>(editing);
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Load current budgets to show which categories already have one and prefill the amount.
  useEffect(() => {
    api.budgets
      .overview()
      .then((o) => {
        setExisting(o.items);
        const current = o.items.find((i) => i.category.id === editing);
        if (current) setAmount(toInput(current.amount));
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : String(e)));
  }, [editing]);

  const budgetOf = (id: number | null) => existing.find((i) => i.category.id === id);
  const hasBudget = !!budgetOf(categoryId);

  function selectCategory(id: number) {
    setCategoryId(id);
    const b = budgetOf(id);
    setAmount(b ? toInput(b.amount) : '');
  }

  async function save() {
    const value = parseAmount(amount);
    if (categoryId === null) return setError('Choisissez une catégorie.');
    if (value === null) return setError('Montant invalide (ex. 400).');
    setError(null);
    setSaving(true);
    try {
      await api.budgets.set(categoryId, value);
      router.back();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
      setSaving(false);
    }
  }

  function confirmDelete() {
    if (categoryId === null) return;
    Alert.alert('Supprimer ce budget ?', 'Les dépenses ne sont pas supprimées.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: () =>
          api.budgets
            .remove(categoryId)
            .then(() => router.back())
            .catch((e) => Alert.alert('Erreur', e instanceof ApiError ? e.message : String(e))),
      },
    ]);
  }

  const selected = expenseCategories.find((c) => c.id === categoryId);

  return (
    <ThemedView style={styles.flex}>
      <Stack.Screen options={{ title: editing ? 'Modifier le budget' : 'Nouveau budget' }} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.four }]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets>
        {editing === null ? (
          <View style={styles.section}>
            <ThemedText type="smallBold">Catégorie</ThemedText>
            <View style={styles.chips}>
              {expenseCategories.map((c) => {
                const isSelected = c.id === categoryId;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => selectCategory(c.id)}
                    style={[
                      styles.chip,
                      { backgroundColor: theme.backgroundElement },
                      isSelected && { backgroundColor: `${c.color}33`, borderColor: c.color },
                    ]}>
                    <ThemedText type="small">
                      {c.icon} {c.name}
                      {budgetOf(c.id) ? ' ✓' : ''}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : (
          selected && (
            <ThemedText type="subtitle" style={styles.center}>
              {selected.icon} {selected.name}
            </ThemedText>
          )
        )}

        <View style={styles.section}>
          <ThemedText type="smallBold">Limite mensuelle</ThemedText>
          <View style={styles.amountRow}>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              placeholder="0"
              placeholderTextColor={theme.textSecondary}
              keyboardType="decimal-pad"
              autoFocus={editing !== null}
              style={[styles.amountInput, { color: theme.text }]}
              accessibilityLabel="Limite mensuelle"
            />
            <ThemedText type="subtitle">DT</ThemedText>
          </View>
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            S&apos;applique à chaque mois. Alerte à 80 % de la limite.
          </ThemedText>
        </View>

        <FormError message={error} />
        <Button title={hasBudget ? 'Enregistrer' : 'Définir le budget'} onPress={save} loading={saving} />
        {hasBudget && (
          <Button title="Supprimer le budget" variant="secondary" onPress={confirmDelete} textStyle={{ color: Brand.danger }} />
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.four },
  section: { gap: Spacing.two },
  center: { textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: Spacing.two },
  amountInput: { fontSize: 48, fontWeight: '600', minWidth: 60, textAlign: 'center' },
});
