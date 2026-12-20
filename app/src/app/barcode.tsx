import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { MealEditor, MealTotals } from '@/components/meal-editor';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Choice, Field, Notice, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Alert } from '@/lib/alert';
import { eatenAtFor, saveMeal } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import type { MealItem } from '@/lib/nutrition';
import { BarcodeLookupError, lookupBarcode, type PackagedFood } from '@/lib/openfoodfacts';

type Step = 'scanning' | 'looking' | 'notfound' | 'review' | 'error';

function portionOptions(food: PackagedFood) {
  const opts: { value: string; label: string; grams: number }[] = [];
  if (food.servingGrams) {
    opts.push({ value: 'serving', label: `1 serving (${Math.round(food.servingGrams)} g)`, grams: food.servingGrams });
  }
  opts.push({ value: '100', label: '100 g', grams: 100 });
  if (food.packageGrams && food.packageGrams > 0 && food.packageGrams <= 2000 && food.packageGrams !== food.servingGrams) {
    opts.push({ value: 'pack', label: `Whole pack (${Math.round(food.packageGrams)} g)`, grams: food.packageGrams });
  }
  return opts;
}

function toItem(food: PackagedFood, grams: number): MealItem {
  return {
    name: food.name,
    grams: Math.round(grams),
    per100: food.per100,
    source: 'barcode',
    sourceLabel: [food.name, food.brand && `(${food.brand})`].filter(Boolean).join(' '),
    confidence: 'high',
  };
}

export default function BarcodeScreen() {
  const db = useDb();
  const theme = useTheme();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const [permission, requestPermission] = useCameraPermissions();
  const [step, setStep] = useState<Step>('scanning');
  const [code, setCode] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [food, setFood] = useState<PackagedFood | null>(null);
  const [portion, setPortion] = useState<string>('');
  const [items, setItems] = useState<MealItem[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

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
      const opts = portionOptions(found);
      setFood(found);
      setPortion(opts[0].value);
      setItems([toItem(found, opts[0].grams)]);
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
        name: food.brand ? `${food.name} (${food.brand})` : food.name,
        items: items.filter((i) => i.grams > 0),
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
    const opts = portionOptions(food);
    return (
      <Screen edges={['bottom']}>
        <View style={styles.productRow}>
          {food.imageUrl ? <Image source={{ uri: food.imageUrl }} style={styles.productImage} contentFit="contain" /> : null}
          <View style={{ flex: 1 }}>
            <ThemedText style={{ fontWeight: 700, fontSize: 20 }}>{food.name}</ThemedText>
            {food.brand ? <ThemedText themeColor="textSecondary">{food.brand}</ThemedText> : null}
            <ThemedText type="small" themeColor="textSecondary">
              {Math.round(food.per100.kcal)} kcal per 100 g
            </ThemedText>
          </View>
        </View>
        <ThemedText type="smallBold">How much did you have?</ThemedText>
        <Choice
          value={portion}
          onChange={(v) => {
            setPortion(v);
            const g = opts.find((o) => o.value === v)?.grams ?? 100;
            setItems((prev) => (prev.length ? [{ ...prev[0], grams: Math.round(g) }, ...prev.slice(1)] : [toItem(food, g)]));
          }}
          options={opts.map((o) => ({ value: o.value, label: o.label }))}
        />
        <MealTotals items={items} />
        <MealEditor items={items} onChange={setItems} />
        <Button title="Save" onPress={save} loading={saving} />
        <Button title="Scan another" variant="ghost" onPress={rescan} />
        <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
          Product data from Open Food Facts (ODbL), a free community database. Check it against the pack.
        </ThemedText>
      </Screen>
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
        <Button
          title="📋  Photograph the nutrition label instead"
          onPress={() => router.replace({ pathname: '/label', params: day ? { day } : {} })}
        />
        <Button title="Scan again" variant="secondary" onPress={rescan} />
      </Screen>
    );
  }

  const manualEntry = (
    <>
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
  productRow: { flexDirection: 'row', gap: Spacing.three, alignItems: 'center' },
  productImage: { width: 72, height: 72, borderRadius: 12, backgroundColor: '#fff' },
});
