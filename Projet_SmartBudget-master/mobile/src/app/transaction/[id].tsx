import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet } from 'react-native';

import { FormError } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { TransactionForm } from '@/components/transaction-form';
import { ThemedView } from '@/components/themed-view';
import { Brand, Spacing } from '@/constants/theme';
import { api, ApiError, type Transaction } from '@/lib/api';

export default function EditTransactionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [transaction, setTransaction] = useState<Transaction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    api.transactions
      .get(Number(id))
      .then(setTransaction)
      .catch((e) => setError(e instanceof ApiError ? e.message : String(e)));
  }, [id]);

  function confirmDelete() {
    Alert.alert('Supprimer cette transaction ?', 'Cette action est définitive.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          try {
            await api.transactions.remove(Number(id));
            router.back();
          } catch (e) {
            setDeleting(false);
            Alert.alert('Erreur', e instanceof ApiError ? e.message : String(e));
          }
        },
      },
    ]);
  }

  if (!transaction) {
    return (
      <ThemedView style={styles.center}>
        {error ? <FormError message={error} /> : <ActivityIndicator />}
      </ThemedView>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: transaction.type === 'income' ? 'Modifier le revenu' : 'Modifier la dépense' }} />
      <TransactionForm
        submitLabel="Enregistrer"
        initial={{
          type: transaction.type,
          amount: String(transaction.amount).replace('.', ','),
          categoryId: transaction.category.id,
          date: transaction.date,
          description: transaction.description,
        }}
        onSubmit={async (data) => {
          await api.transactions.update(transaction.id, data);
          router.back();
        }}
        footer={
          <Button
            title="Supprimer"
            variant="secondary"
            onPress={confirmDelete}
            loading={deleting}
            style={{ marginTop: Spacing.two }}
            textStyle={{ color: Brand.danger }}
          />
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
});
