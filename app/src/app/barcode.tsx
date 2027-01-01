import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { MealReview } from '@/components/meal-review';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, Notice, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getUnsaved, useUnsaved } from '@/hooks/use-unsaved';
import { Alert } from '@/lib/alert';
import { eatenAtFor, saveMeal } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import { CALORIES_ONLY, type MealItem } from '@/lib/nutrition';
import { packPortions } from '@/lib/pack-servings';
import { BarcodeLookupError, lookupBarcode, type PackagedFood } from '@/lib/openfoodfacts';

type Step = 'scanning' | 'looking' | 'notfound' | 'review' | 'error';

function toItem(food: PackagedFood): MealItem {
  const { portions, start, source } = packPortions(food);
  return {
    name: food.name,
    grams: start,
    per100: food.per100,
    source: 'barcode',
    sourceLabel: [food.name, food.brand && `(${food.brand})`].filter(Boolean).join(' '),
    confidence: 'high',
    portions,
    note: food.caloriesOnly ? CALORIES_ONLY : source,
    more: food.more,
    guess: true, // shows the sizes without opening the row
  };
}

export default function BarcodeScreen() {
  const db = useDb();
  const theme = useTheme();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const [permission, requestPermission] = useCameraPermissions();
  const [kept] = useState(() => getUnsaved<{ food: PackagedFood; name: string; items: MealItem[] }>('barcode'));
  const [step, setStep] = useState<Step>(kept ? 'review' : 'scanning');
  const [code, setCode] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [food, setFood] = useState<PackagedFood | null>(kept?.food ?? null);
  const [name, setName] = useState(kept?.name ?? '');
  const [items, setItems] = useState<MealItem[]>(kept?.items ?? []);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  useUnsaved('barcode', useMemo(() => (step === 'review' && food && items.length ? { food, name, items } : null), [step, food, name, items]));

  const lookup = async (raw: string) => {
    if (busy.current) return;
    busy.current = true;
    setCode(raw);
    setStep('looking');
    try {
      const found = await lookupBarcode(raw);
      if (!found) {
        setStep('notfound');
        return;
      }
      setFood(found);
      setItems([toItem(found)]);
      setName(found.brand ? `${found.name} (${found.brand})` : found.name);
      setStep('review');
    } catch (e: any) {
      setError(e instanceof BarcodeLookupError ? e.message : String(e?.message ?? e));
      setStep('error');
    } finally {
      busy.current = false;
    }
  };

  const onScanned = (r: BarcodeScanningResult) => {
    if (step === 'scanning' && r.data) lookup(r.data);
  };

  const toLabel = () => router.replace({ pathname: '/label', params: day ? { day } : {} });

  const rescan = () => {
    setFood(null);
    setItems([]);
    setStep('scanning');
  };

  const save = async () => {
    if (!food || items.length === 0) return;
    setSaving(true);
    try {
      await saveMeal(db, {
        name: name.trim() || food.name,
        items: items.filter((i) => i.grams > 0).map(({ guess: _guess, ...i }) => i),
        photoUri: food.imageUrl,
        eatenAt: eatenAtFor(day),
        provider: 'openfoodfacts',
      });
      router.dismissAll();
    } catch (e: any) {
      Alert.alert('Couldn’t save', String(e?.message ?? e));
    } finally {
      setSaving(false);
    }
  };

  if (step === 'review' && food) {
    return (
      <MealReview
        photoUri={food.imageUrl}
        photoFit="contain"
        name={name}
        onName={setName}
        items={items}
        onItems={setItems}
        saveTitle="Save"
        onSave={save}
        saving={saving}
        below={
          <>
            <Button title="Scan another" variant="ghost" onPress={rescan} />
            <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
              {Math.round(food.per100.kcal)} kcal per 100 g. Product data from Open Food Facts (ODbL), a free community database. Check it against the pack.
            </ThemedText>
          </>
        }
      />
    );
  }

  if (step === 'looking') {
    return (
      <Screen edges={['bottom']}>
        <View style={{ alignItems: 'center', gap: Spacing.two, marginTop: Spacing.five }}>
          <ActivityIndicator size="large" />
          <ThemedText>Looking up {code}…</ThemedText>
        </View>
      </Screen>
    );
  }

  if (step === 'notfound' || step === 'error') {
    return (
      <Screen edges={['bottom']}>
        <Notice tone={step === 'error' ? 'danger' : 'warning'}>
          {step === 'error'
            ? error
            : `Barcode ${code} isn’t in Open Food Facts yet (or has no nutrition info).`}
        </Notice>
        <Button title="Photograph the nutrition label" onPress={toLabel} />
        <Button
          title="Type in the numbers from the pack"
          variant="secondary"
          onPress={() => router.replace({ pathname: '/my-food', params: { kind: 'food', ...(day ? { day } : null) } })}
        />
        <Button title="Scan again" variant="ghost" onPress={rescan} />
      </Screen>
    );
  }

  const manualEntry = (
    <>
      <Button title="Photograph the nutrition label" variant="secondary" onPress={toLabel} />
      <ThemedText type="small" themeColor="textSecondary">
        Won’t scan? Type the numbers under the barcode:
      </ThemedText>
      <View style={{ flexDirection: 'row', gap: Spacing.two }}>
        <Field value={manualCode} onChangeText={setManualCode} keyboardType="number-pad" placeholder="e.g. 3017620422003" maxLength={14} />
        <Button title="Look up" onPress={() => lookup(manualCode)} disabled={manualCode.replace(/\D/g, '').length < 8} />
      </View>
    </>
  );

  // Scanning
  if (!permission) return <ActivityIndicator style={{ marginTop: 40 }} />;
  if (!permission.granted) {
    return (
      <Screen edges={['bottom']}>
        <ThemedText>The camera is needed to scan barcodes.</ThemedText>
        <Button title="Allow camera" onPress={requestPermission} />
        {!permission.canAskAgain && (
          <ThemedText type="small" themeColor="textSecondary">
            {Platform.OS === 'web'
              ? 'Camera access was blocked. Allow the camera for this site in your browser settings, or type the barcode number instead.'
              : 'Camera access was turned off. Enable it in the iPhone Settings app → Expo Go → Camera.'}
          </ThemedText>
        )}
        <Card>{manualEntry}</Card>
      </Screen>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
        onBarcodeScanned={step === 'scanning' ? onScanned : undefined}
      />
      <View style={styles.overlay} pointerEvents="box-none">
        <View style={[styles.frame, { borderColor: theme.accent }]} />
        <ThemedText style={styles.hint}>Point at the barcode on the pack</ThemedText>
      </View>
      <Card style={styles.manual}>{manualEntry}</Card>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  frame: { width: '80%', height: 160, borderWidth: 3, borderRadius: 16 },
  hint: { color: '#fff', fontWeight: 600, textShadowColor: '#000', textShadowRadius: 6 },
  manual: { position: 'absolute', left: Spacing.three, right: Spacing.three, bottom: Spacing.five },
});
