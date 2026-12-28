import DateTimePicker from '@react-native-community/datetimepicker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormError } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api, ApiError } from '@/lib/api';
import { formatDate, parseAmount, parseISODate, toISODate } from '@/lib/format';

const ICONS = ['🎯', '💻', '📱', '🚗', '🏖️', '✈️', '🏠', '🎓', '💍', '🎁', '🛟', '🐷'];

function inSixMonths(): string {
  const d = new Date();
  d.setMonth(d.getMonth() + 6);
  return toISODate(d);
}

/** Create a savings goal, or edit one (`?id=`). */
export default function EditGoalScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const editing = params.id ? Number(params.id) : null;
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  const [icon, setIcon] = useState(ICONS[0]);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [deadline, setDeadline] = useState<string | null>(inSixMonths());
  const [showAndroidPicker, setShowAndroidPicker] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editing === null) return;
    api.savings
      .get(editing)
      .then((g) => {
        setIcon(g.icon);
        setName(g.name);
        setTarget(String(g.target_amount).replace('.', ','));
        setDeadline(g.deadline);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : String(e)));
  }, [editing]);

  async function save() {
    const value = parseAmount(target);
    if (!name.trim()) return setError('Donnez un nom à l’objectif.');
    if (value === null) return setError('Montant invalide (ex. 2500).');
    setError(null);
    setSaving(true);
    const data = { name: name.trim(), icon, target_amount: value, deadline };
    try {
      if (editing === null) {
        const goal = await api.savings.create(data);
        router.replace(`/savings/${goal.id}`);
      } else {
        await api.savings.update(editing, data);
        router.back();
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
      setSaving(false);
    }
  }

  function confirmDelete() {
    if (editing === null) return;
    Alert.alert('Supprimer cet objectif ?', 'Son historique de versements sera supprimé.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: () =>
          api.savings
            .remove(editing)
            .then(() => router.dismissTo('/savings'))
            .catch((e) => Alert.alert('Erreur', e instanceof ApiError ? e.message : String(e))),
      },
    ]);
  }

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);

  return (
    <ThemedView style={styles.flex}>
      <Stack.Screen options={{ title: editing ? 'Modifier l’objectif' : 'Nouvel objectif' }} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.four }]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets>
        <View style={styles.icons}>
          {ICONS.map((i) => (
            <Pressable
              key={i}
              onPress={() => setIcon(i)}
              accessibilityRole="radio"
              accessibilityState={{ selected: i === icon }}
              style={[
                styles.iconChip,
                { backgroundColor: theme.backgroundElement },
                i === icon && { borderColor: Brand.green, backgroundColor: `${Brand.green}33` },
              ]}>
              <ThemedText style={styles.iconText}>{i}</ThemedText>
            </Pressable>
          ))}
        </View>

        <TextField label="Nom" value={name} onChangeText={setName} placeholder="ex. Ordinateur portable" maxLength={80} />

        <View style={styles.section}>
          <ThemedText type="smallBold">Montant à atteindre</ThemedText>
          <View style={styles.amountRow}>
            <TextInput
              value={target}
              onChangeText={setTarget}
              placeholder="0"
              placeholderTextColor={theme.textSecondary}
              keyboardType="decimal-pad"
              style={[styles.amountInput, { color: theme.text }]}
              accessibilityLabel="Montant à atteindre"
            />
            <ThemedText type="subtitle">DT</ThemedText>
          </View>
        </View>

        <View style={[styles.section, styles.rowBetween]}>
          <ThemedText type="smallBold">Date limite</ThemedText>
          <Switch
            value={deadline !== null}
            onValueChange={(on) => setDeadline(on ? inSixMonths() : null)}
            accessibilityLabel="Date limite"
          />
        </View>
        {deadline !== null &&
          (Platform.OS === 'ios' ? (
            <View style={styles.rowBetween}>
              <ThemedText type="small" themeColor="textSecondary">
                Atteindre l’objectif avant le
              </ThemedText>
              <DateTimePicker
                value={parseISODate(deadline)}
                mode="date"
                display="compact"
                locale="fr-FR"
                minimumDate={tomorrow}
                onChange={(_, d) => d && setDeadline(toISODate(d))}
              />
            </View>
          ) : (
            <>
              <Pressable onPress={() => setShowAndroidPicker(true)}>
                <ThemedText type="linkPrimary">Avant le {formatDate(deadline)}</ThemedText>
              </Pressable>
              {showAndroidPicker && (
                <DateTimePicker
                  value={parseISODate(deadline)}
                  mode="date"
                  minimumDate={tomorrow}
                  onChange={(_, d) => {
                    setShowAndroidPicker(false);
                    if (d) setDeadline(toISODate(d));
                  }}
                />
              )}
            </>
          ))}

        <FormError message={error} />
        <Button title={editing ? 'Enregistrer' : 'Créer l’objectif'} onPress={save} loading={saving} />
        {editing !== null && (
          <Button title="Supprimer l’objectif" variant="secondary" onPress={confirmDelete} textStyle={{ color: Brand.danger }} />
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.four },
  section: { gap: Spacing.two },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, justifyContent: 'center' },
  iconChip: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  iconText: { fontSize: 24, lineHeight: 30 },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: Spacing.two },
  amountInput: { fontSize: 40, fontWeight: '600', minWidth: 60, textAlign: 'center' },
});
