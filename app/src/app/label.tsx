import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';

import { ConsentScreen, NeedsKeyScreen } from '@/components/consent';
import { MealEditor, MealTotals } from '@/components/meal-editor';
import { ThemedText } from '@/components/themed-text';
import { Button, Notice, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Alert } from '@/lib/alert';
import { labelToItem, readLabel, type LabelReading } from '@/lib/ai/label';
import { AiError } from '@/lib/ai/providers';
import { eatenAtFor, saveMeal } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import { persistPhoto, prepareImage } from '@/lib/image';
import type { MealItem } from '@/lib/nutrition';
import { loadAiSettings, type AiSettings } from '@/lib/settings';

type Step = 'pick' | 'consent' | 'reading' | 'review' | 'error';

const SERVING_STEPS = [0.5, 1, 1.5, 2, 3];

export default function LabelScreen() {
  const db = useDb();
  const theme = useTheme();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [step, setStep] = useState<Step>('pick');
  const [photo, setPhoto] = useState<{ uri: string; base64: string } | null>(null);
  const [reading, setReading] = useState<LabelReading | null>(null);
  const [servings, setServings] = useState(1);
  const [name, setName] = useState('');
  const [items, setItems] = useState<MealItem[]>([]);
  const [error, setError] = useState<{ message: string; kind?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const runId = useRef(0);

  useFocusEffect(
    useCallback(() => {
      loadAiSettings().then(setSettings);
    }, [])
  );

  const run = async (img: { uri: string; base64: string }) => {
    if (!settings?.online) return;
    const id = ++runId.current;
    setStep('reading');
    try {
      const r = await readLabel({
        provider: settings.provider,
        model: settings.model,
        apiKey: settings.apiKey ?? '',
        imageBase64: img.base64,
      });
      if (id !== runId.current) return;
      setReading(r);
      setName(r.productName);
      setServings(1);
      setItems([labelToItem(r, 1)]);
      setStep('review');
    } catch (e: any) {
      if (id !== runId.current) return;
      setError({ message: e instanceof AiError ? e.message : `Something went wrong: ${e?.message ?? e}`, kind: e?.kind });
      setStep('error');
    }
  };

  const pick = async (source: 'camera' | 'library') => {
    try {
      let result: ImagePicker.ImagePickerResult;
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Camera access needed', 'Allow camera access in iPhone Settings, or choose a photo instead.');
          return;
        }
        result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 });
      } else {
        result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
      }
      if (result.canceled || !result.assets[0]) return;
      const a = result.assets[0];
      // Labels have small print, so keep a little more resolution than meal photos.
      const img = await prepareImage(a.uri, a.width, a.height, 1400);
      setPhoto(img);
      if (!settings?.consented) setStep('consent');
      else run(img);
    } catch (e: any) {
      Alert.alert('Couldn’t open that photo', String(e?.message ?? e));
    }
  };

  const changeServings = (s: number) => {
    if (!reading) return;
    setServings(s);
    const fresh = labelToItem(reading, s);
    setItems((prev) => (prev.length ? [{ ...prev[0], grams: fresh.grams }, ...prev.slice(1)] : [fresh]));
  };

  const save = async () => {
    if (items.length === 0) return;
    setSaving(true);
    try {
      await saveMeal(db, {
        name: name.trim() || 'Packaged food',
        items: items.filter((i) => i.grams > 0),
        photoUri: photo ? persistPhoto(photo.uri) : null,
        eatenAt: eatenAtFor(day),
        provider: settings ? `${settings.provider}:${settings.model}` : undefined,
      });
      router.dismissAll();
    } catch (e: any) {
      Alert.alert('Couldn’t save', String(e?.message ?? e));
    } finally {
      setSaving(false);
    }
  };

  if (settings && !settings.online) return <NeedsKeyScreen />;

  if (step === 'consent' && settings) {
    return (
      <ConsentScreen
        provider={settings.provider}
        onAgree={() => {
          setSettings({ ...settings, consented: true });
          if (photo) run(photo);
        }}
        onDecline={() => {
          setPhoto(null);
          setStep('pick');
        }}
      />
    );
  }

  if (step === 'reading') {
    return (
      <Screen edges={['bottom']}>
        {photo && <Image source={{ uri: photo.uri }} style={styles.preview} contentFit="cover" />}
        <View style={{ alignItems: 'center', gap: Spacing.two, marginTop: Spacing.three }}>
          <ActivityIndicator size="large" />
          <ThemedText>Reading the label…</ThemedText>
        </View>
        <Button
          title="Cancel"
          variant="ghost"
          onPress={() => {
            runId.current++;
            setStep('pick');
          }}
        />
      </Screen>
    );
  }

  if (step === 'error' && error) {
    return (
      <Screen edges={['bottom']}>
        {photo && <Image source={{ uri: photo.uri }} style={styles.previewSmall} contentFit="cover" />}
        <Notice tone="danger">{error.message}</Notice>
        {photo && <Button title="Try again" onPress={() => run(photo)} />}
        <Button title="Take a new photo" variant="secondary" onPress={() => setStep('pick')} />
      </Screen>
    );
  }

  if (step === 'review' && reading) {
    const servingText = reading.per100Only
      ? '100 g'
      : reading.servingDescription || (reading.servingGrams ? `${Math.round(reading.servingGrams)} g` : 'serving size not printed');
    return (
      <Screen edges={['bottom']}>
        {photo && <Image source={{ uri: photo.uri }} style={styles.previewSmall} contentFit="cover" />}
        <TextInput
          value={name}
          onChangeText={setName}
          style={[styles.name, { color: theme.text }]}
          accessibilityLabel="Food name"
        />
        <ThemedText type="small" themeColor="textSecondary">
          Label: {Math.round(reading.kcal)} kcal per {servingText}
        </ThemedText>
        <ThemedText type="smallBold">{reading.per100Only ? 'How many 100 g portions?' : 'How many servings?'}</ThemedText>
        <View style={styles.stepRow}>
          {SERVING_STEPS.map((s) => {
            const selected = servings === s;
            return (
              <Button
                key={s}
                title={`${s}`}
                variant={selected ? 'primary' : 'secondary'}
                onPress={() => changeServings(s)}
                style={{ flex: 1, paddingHorizontal: 0 }}
              />
            );
          })}
        </View>
        <MealTotals items={items} />
        {reading.servingGrams === 0 && !reading.per100Only && (
          <Notice tone="warning">
            The label didn’t show a serving weight, so grams below are approximate — the calories per serving are right.
          </Notice>
        )}
        <MealEditor items={items} onChange={setItems} />
        <Button title="Save" onPress={save} loading={saving} />
        <Button title="Retake photo" variant="ghost" onPress={() => setStep('pick')} />
      </Screen>
    );
  }

  // pick
  return (
    <Screen edges={['bottom']}>
      <ThemedText>
        Photograph the <ThemedText style={{ fontWeight: 700 }}>Nutrition Facts</ThemedText> panel on the pack. Labels
        are printed facts, so this is much more accurate than a meal photo.
      </ThemedText>
      <Notice>Fill the frame with the label, hold steady, and avoid glare.</Notice>
      <Button title="📷  Take a photo of the label" onPress={() => pick('camera')} disabled={!settings} />
      <Button title="🖼️  Choose from library" variant="secondary" onPress={() => pick('library')} disabled={!settings} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  preview: { width: '100%', aspectRatio: 3 / 4, borderRadius: 16 },
  previewSmall: { width: '100%', height: 140, borderRadius: 16 },
  name: { fontSize: 24, fontWeight: 700 },
  stepRow: { flexDirection: 'row', gap: Spacing.two },
});
