import { router, useLocalSearchParams } from 'expo-router';

import { TransactionForm } from '@/components/transaction-form';
import { api } from '@/lib/api';
import { toISODate } from '@/lib/format';

export default function NewTransactionScreen() {
  const { type } = useLocalSearchParams<{ type?: string }>();

  return (
    <TransactionForm
      submitLabel="Ajouter"
      initial={{
        type: type === 'income' ? 'income' : 'expense',
        amount: '',
        categoryId: null,
        date: toISODate(new Date()),
        description: '',
      }}
      onSubmit={async (data) => {
        await api.transactions.create(data);
        router.back();
      }}
    />
  );
}
