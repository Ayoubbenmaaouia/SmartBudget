import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormError } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { TransactionForm } from '@/components/transaction-form';
import { Brand, Spacing } from '@/constants/theme';
import { api, ApiError, type ScanResult, type ScanSource } from '@/lib/api';

/** Wider photos don't read better but take longer to upload and to OCR. */
const UPLOAD_WIDTH = 1600;
const STEPS = ['Lecture du ticket…', "Recherche de l'enseigne…", 'Analyse par l’IA…', 'Vérification des montants…'];

type State =
  | { step: 'pick'; error?: string }
  | { step: 'analyzing'; uri: string }
  | { step: 'review'; uri: string; result: ScanResult };

export default function ScanReceiptScreen() {
  const [state, setState] = useState<State>({ step: 'pick' });

  async function pick(source: 'camera' | 'library') {
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setState({
          step: 'pick',
          error: "Accès à l'appareil photo refusé. Autorisez-le dans les réglages, ou choisissez une photo.",
        });
        return;
      }
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
    const picked =
      source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (picked.canceled) return;
    const asset = picked.assets[0];

    setState({ step: 'analyzing', uri: asset.uri });
    try {
      // Resize + re-encode as JPEG: smaller upload, and converts iPhone HEIC photos the server can't read
      const context = ImageManipulator.manipulate(asset.uri);
      if (asset.width > UPLOAD_WIDTH) context.resize({ width: UPLOAD_WIDTH, height: null });
      const rendered = await context.renderAsync();
      const photo = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });

      const result = await api.transactions.scan({ uri: photo.uri });
      setState({ step: 'review', uri: photo.uri, result });
    } catch (e) {
      setState({ step: 'pick', error: e instanceof ApiError ? e.message : "La photo n'a pas pu être analysée." });
    }
  }

  if (state.step === 'review') {
    const { draft } = state.result;
    return (
      <TransactionForm
        submitLabel="Enregistrer la dépense"
        initial={{
          type: 'expense',
          amount: draft.amount !== null ? String(draft.amount).replace('.', ',') : '',
          categoryId: draft.category_id,
          date: draft.date,
          // Kept as is: the merchant name is what the app learns from next time
          description: draft.description,
        }}
        header={
          <ScanSummary uri={state.uri} result={state.result} onRetake={() => setState({ step: 'pick' })} />
        }
        onSubmit={async (data) => {
          await api.transactions.create(data);
          router.back();
        }}
      />
    );
  }

  return state.step === 'analyzing' ? <Analyzing uri={state.uri} /> : <PickPhoto onPick={pick} error={state.error} />;
}

function PickPhoto({ onPick, error }: { onPick: (source: 'camera' | 'library') => void; error?: string }) {
  const insets = useSafeAreaInsets();
  return (
    <ThemedView style={styles.flex}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.four }]}>
        <View style={styles.hero}>
          <ThemedText style={styles.heroIcon}>🧾</ThemedText>
          <ThemedText type="subtitle" style={styles.center}>
            Scannez votre ticket
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.center}>
            SmartBudget lit le montant, la date et l’enseigne, puis propose la catégorie. Vous vérifiez avant
            d’enregistrer.
          </ThemedText>
        </View>

        <ThemedView type="backgroundElement" style={styles.tips}>
          <ThemedText type="smallBold">Pour une bonne lecture</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            • Ticket bien à plat, entier, avec le total visible{'\n'}• Bonne lumière, sans reflet ni ombre{'\n'}•
            Photo prise de face, pas en biais
          </ThemedText>
        </ThemedView>

        <FormError message={error ?? null} />
        <Button title="📷  Prendre une photo" onPress={() => onPick('camera')} />
        <Button title="🖼️  Choisir dans la galerie" variant="secondary" onPress={() => onPick('library')} />
      </ScrollView>
    </ThemedView>
  );
}

function Analyzing({ uri }: { uri: string }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 1800);
    return () => clearInterval(timer);
  }, []);

  return (
    <ThemedView style={[styles.flex, styles.analyzing]}>
      <Image source={{ uri }} style={styles.preview} contentFit="contain" />
      <ActivityIndicator size="large" />
      <ThemedText type="smallBold">{STEPS[step]}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Quelques secondes…
      </ThemedText>
    </ThemedView>
  );
}

const SOURCE_LABELS: Record<ScanSource, string> = {
  'ia+vérifié': 'lu sur le ticket, confirmé par l’IA',
  ia: 'proposé par l’IA',
  règles: 'lu sur le ticket',
  aucune: 'non détecté',
  ticket: 'lue sur le ticket',
  "aujourd'hui": 'non lue, date du jour',
  historique: 'd’après vos dépenses précédentes',
  dictionnaire: 'enseigne reconnue',
  défaut: 'à choisir',
  correspondance: 'enseigne reconnue',
};

function confidenceLabel(value: number): { label: string; color: string } {
  if (value >= 0.75) return { label: 'Fiabilité élevée', color: Brand.success };
  if (value >= 0.5) return { label: 'Fiabilité moyenne', color: Brand.warning };
  return { label: 'Fiabilité faible', color: Brand.danger };
}

function ScanSummary({ uri, result, onRetake }: { uri: string; result: ScanResult; onRetake: () => void }) {
  const confidence = confidenceLabel(result.confidence);
  const rows: [string, ScanSource][] = [
    ['Montant', result.sources.amount],
    ['Date', result.sources.date],
    ['Catégorie', result.sources.category],
  ];

  return (
    <ThemedView type="backgroundElement" style={styles.summary}>
      <View style={styles.summaryTop}>
        <Image source={{ uri }} style={styles.thumbnail} contentFit="cover" />
        <View style={styles.flex}>
          <ThemedText type="smallBold">Vérifiez les informations</ThemedText>
          <View style={[styles.badge, { backgroundColor: `${confidence.color}33` }]}>
            <ThemedText type="small" style={{ color: confidence.color }}>
              {confidence.label} · {Math.round(result.confidence * 100)} %
            </ThemedText>
          </View>
          {rows.map(([label, source]) => (
            <ThemedText key={label} type="small" themeColor="textSecondary">
              {label} : {SOURCE_LABELS[source] ?? source}
            </ThemedText>
          ))}
        </View>
      </View>
      {result.warnings.map((w) => (
        <ThemedText key={w} type="small" style={{ color: Brand.warning }}>
          ⚠️ {w}
        </ThemedText>
      ))}
      <Button title="Reprendre la photo" variant="secondary" onPress={onRetake} />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  content: { padding: Spacing.four, gap: Spacing.three },
  hero: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.four },
  heroIcon: { fontSize: 56, lineHeight: 68 },
  tips: { padding: Spacing.three, borderRadius: Spacing.three, gap: Spacing.one },
  analyzing: { alignItems: 'center', justifyContent: 'center', gap: Spacing.three, padding: Spacing.four },
  preview: { width: '70%', aspectRatio: 3 / 4, borderRadius: Spacing.three, opacity: 0.6 },
  summary: { padding: Spacing.three, borderRadius: Spacing.three, gap: Spacing.two },
  summaryTop: { flexDirection: 'row', gap: Spacing.three },
  thumbnail: { width: 64, height: 86, borderRadius: Spacing.two },
  badge: { alignSelf: 'flex-start', paddingHorizontal: Spacing.two, paddingVertical: 2, borderRadius: 999, marginVertical: Spacing.one },
});
