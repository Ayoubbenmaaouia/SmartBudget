import DateTimePicker from '@react-native-community/datetimepicker';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormError } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { SegmentedControl } from '@/components/segmented-control';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand, Spacing } from '@/constants/theme';
import { useCategories } from '@/hooks/use-categories';
import { useTheme } from '@/hooks/use-theme';
import { api, ApiError, type Category, type TransactionInput, type TransactionType } from '@/lib/api';
import { formatDayLabel, parseAmount, parseISODate, toISODate } from '@/lib/format';

export type TransactionFormValues = {
  type: TransactionType;
  amount: string;
  categoryId: number | null;
  date: string;
  description: string;
};

type Props = {
  initial: TransactionFormValues;
  submitLabel: string;
  onSubmit: (data: TransactionInput) => Promise<void>;
  /** Extra content under the submit button (e.g. delete). */
  footer?: ReactNode;
  /** Extra content above the form (e.g. the receipt scan summary). */
  header?: ReactNode;
};

const SUGGEST_DELAY_MS = 500;

export function TransactionForm({ initial, submitLabel, onSubmit, footer, header }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { categories, error: categoriesError } = useCategories();

  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<{ amount?: string; category?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showAndroidPicker, setShowAndroidPicker] = useState(false);
  // US6: suggest a category from the description. Applied directly while the user has not
  // picked one; once they have, it is only offered (a tap applies it), never imposed.
  const [categoryPicked, setCategoryPicked] = useState(initial.categoryId !== null);
  // The suggestion is kept with the text it was computed for: it disappears as soon as the text changes
  const [suggestion, setSuggestion] = useState<{ text: string; category: Category | null } | null>(null);
  const description = values.description.trim();
  const suggested =
    values.type === 'expense' && suggestion?.text === description ? suggestion.category : null;

  useEffect(() => {
    const text = description;
    // Unchanged description (editing, scanned receipt): its category was already chosen
    if (values.type !== 'expense' || text.length < 3 || text === initial.description.trim()) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      api.transactions
        .suggestCategory(text)
        .then((s) => {
          if (cancelled) return;
          setSuggestion({ text, category: s.category });
          if (s.category && !categoryPicked) setValues((v) => ({ ...v, categoryId: s.category!.id }));
        })
        .catch(() => {}); // a suggestion is optional: ignore network errors
    }, SUGGEST_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [description, values.type, categoryPicked, initial.description]);

  const set = <K extends keyof TransactionFormValues>(key: K, value: TransactionFormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const visibleCategories = categories.filter((c) => c.type === values.type);

  function changeType(type: TransactionType) {
    // Categories are typed: drop the selection when switching between income and expense.
    setValues((v) => ({ ...v, type, categoryId: type === v.type ? v.categoryId : null }));
  }

  async function submit() {
    const amount = parseAmount(values.amount);
    const next = {
      amount: amount === null ? 'Montant invalide (ex. 87,500).' : undefined,
      category: values.categoryId === null ? 'Choisissez une catégorie.' : undefined,
    };
    setErrors(next);
    setFormError(null);
    if (amount === null || values.categoryId === null) return;

    setSubmitting(true);
    try {
      await onSubmit({
        type: values.type,
        amount,
        category_id: values.categoryId,
        date: values.date,
        description: values.description.trim(),
      });
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : 'Une erreur est survenue.');
      setSubmitting(false);
    }
  }

  const amountColor = values.type === 'income' ? Brand.success : theme.text;

  return (
    <ThemedView style={styles.flex}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.four }]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets>
        {header}
        <SegmentedControl
          value={values.type}
          onChange={changeType}
          options={[
            { value: 'expense', label: 'Dépense' },
            { value: 'income', label: 'Revenu' },
          ]}
        />

        <View style={styles.amountBlock}>
          <View style={styles.amountRow}>
            <TextInput
              value={values.amount}
              onChangeText={(t) => set('amount', t)}
              placeholder="0"
              placeholderTextColor={theme.textSecondary}
              keyboardType="decimal-pad"
              style={[styles.amountInput, { color: amountColor }]}
              autoFocus={!initial.amount}
              accessibilityLabel="Montant"
            />
            <ThemedText type="subtitle" style={{ color: amountColor }}>
              DT
            </ThemedText>
          </View>
          {errors.amount ? (
            <ThemedText type="small" style={{ color: Brand.danger, textAlign: 'center' }}>
              {errors.amount}
            </ThemedText>
          ) : null}
        </View>

        <View style={styles.section}>
          <ThemedText type="smallBold">Catégorie</ThemedText>
          {categoriesError ? <FormError message={categoriesError} /> : null}
          <View style={styles.chips}>
            {visibleCategories.map((c) => {
              const selected = c.id === values.categoryId;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => {
                    setCategoryPicked(true);
                    set('categoryId', c.id);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={[
                    styles.chip,
                    { backgroundColor: theme.backgroundElement },
                    selected && { backgroundColor: `${c.color}33`, borderColor: c.color },
                  ]}>
                  <ThemedText type="small">
                    {c.icon} {c.name}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
          {errors.category ? (
            <ThemedText type="small" style={{ color: Brand.danger }}>
              {errors.category}
            </ThemedText>
          ) : null}
        </View>

        <View style={[styles.section, styles.dateRow]}>
          <ThemedText type="smallBold">Date</ThemedText>
          {Platform.OS === 'ios' ? (
            <DateTimePicker
              value={parseISODate(values.date)}
              mode="date"
              display="compact"
              locale="fr-FR"
              maximumDate={new Date()}
              onChange={(_, d) => d && set('date', toISODate(d))}
            />
          ) : (
            <>
              <Pressable onPress={() => setShowAndroidPicker(true)}>
                <ThemedText type="linkPrimary">{formatDayLabel(values.date)}</ThemedText>
              </Pressable>
              {showAndroidPicker && (
                <DateTimePicker
                  value={parseISODate(values.date)}
                  mode="date"
                  maximumDate={new Date()}
                  onChange={(_, d) => {
                    setShowAndroidPicker(false);
                    if (d) set('date', toISODate(d));
                  }}
                />
              )}
            </>
          )}
        </View>

        <TextField
          label="Description (facultatif)"
          value={values.description}
          onChangeText={(t) => set('description', t)}
          placeholder={values.type === 'expense' ? 'ex. Carrefour' : 'ex. Salaire octobre'}
          maxLength={255}
          returnKeyType="done"
        />
        {suggested ? (
          suggested.id === values.categoryId ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.suggestion}>
              ✨ Catégorie suggérée : {suggested.icon} {suggested.name}
            </ThemedText>
          ) : (
            <Pressable
              onPress={() => {
                setCategoryPicked(true);
                set('categoryId', suggested.id);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Appliquer la catégorie suggérée ${suggested.name}`}
              style={[styles.suggestChip, { borderColor: suggested.color, backgroundColor: `${suggested.color}1A` }]}>
              <ThemedText type="small">
                ✨ Suggestion : {suggested.icon} {suggested.name}
              </ThemedText>
              <ThemedText type="smallBold" style={{ color: suggested.color }}>
                Appliquer
              </ThemedText>
            </Pressable>
          )
        ) : null}

        <FormError message={formError} />
        <Button title={submitLabel} onPress={submit} loading={submitting} />
        {footer}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.four },
  amountBlock: { gap: Spacing.one },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: Spacing.two },
  amountInput: { fontSize: 48, fontWeight: '600', minWidth: 60, textAlign: 'center' },
  section: { gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  suggestion: { marginTop: -Spacing.three },
  suggestChip: {
    marginTop: -Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 999,
    borderWidth: 1,
  },
  dateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
