/**
 * Log packaged food from a photo of its nutrition label.
 * The website reads it on the device; elsewhere, or if an online AI is chosen in Settings, that reads it.
 * Either way the numbers are shown beside the label to be checked before anything is logged.
 */
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ConsentScreen, NeedsKeyScreen } from '@/components/consent';
import { FoodForm } from '@/components/food-form';
import { ThemedText } from '@/components/themed-text';
import { Button, Notice, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useMyFoods } from '@/hooks/use-my-foods';
import { useTheme } from '@/hooks/use-theme';
import { readLabel } from '@/lib/ai/label';
import { AiError } from '@/lib/ai/providers';
import { setDraft } from '@/lib/draft';
import { prepareImage } from '@/lib/image';
import type { PrintedLabel } from '@/lib/label-text';
import type { MyFood } from '@/lib/my-foods';
import { pickPhoto } from '@/lib/pick-photo';
import { askBeforeLabelReader, canReadLabels, closeLabelReader, readLabelHere } from '@/lib/read-label';
import { LABEL_READER_MB, type LabelProgress } from '@/lib/read-label-types';
import { loadAiSettings, type AiSettings } from '@/lib/settings';

type Step = 'pick' | 'download' | 'consent' | 'reading' | 'check' | 'error';
type Photo = { uri: string; base64: string };

const EMPTY: PrintedLabel = { per: 'serving', unit: 'g', servingSize: null, servingText: '', values: { kcal: null, carbs: null, protein: null, fat: null }, plain: true };

export default function LabelScreen() {
  const theme = useTheme();
  const { keep } = useMyFoods();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [step, setStep] = useState<Step>('pick');
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [closeUp, setCloseUp] = useState<string | null>(null);
  const [progress, setProgress] = useState<LabelProgress>(null);
  const [label, setLabel] = useState<PrintedLabel>(EMPTY);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const runId = useRef(0);

  useEffect(() => {
    const runs = runId;
    loadAiSettings().then(setSettings);
    return () => {
      runs.current++; // ignore an answer that arrives after leaving
      closeLabelReader();
    };
  }, []);

  const here = canReadLabels && !settings?.online;

  const read = useCallback(async (img: Photo, ai: AiSettings | null) => {
    const id = ++runId.current;
    setStep('reading');
    setProgress(null);
    setCloseUp(null);
    setName('');
    try {
      let found: PrintedLabel | null;
      if (ai) {
        const r = await readLabel({ provider: ai.provider, model: ai.model, apiKey: ai.apiKey ?? '', imageBase64: img.base64 });
        if (id !== runId.current) return;
        found = {
          per: r.per100Only ? '100' : 'serving',
          unit: 'g',
          servingSize: r.servingGrams || null,
          servingText: r.servingDescription,
          values: { kcal: r.kcal, carbs: r.carbs, protein: r.protein, fat: r.fat },
          plain: true,
        };
        setName(r.productName);
      } else {
        const r = await readLabelHere(img.uri, (p) => id === runId.current && setProgress(p));
        if (id !== runId.current) return;
        found = r.label;
        setCloseUp(r.closeUp);
      }
      if (!found || Object.values(found.values).every((v) => v == null)) {
        setError('We couldn’t find a nutrition label in this photo. Get close, hold steady and avoid glare.');
        setStep('error');
        return;
      }
      setLabel(found);
      setStep('check');
    } catch (e) {
      if (id !== runId.current) return;
      setError(e instanceof AiError ? e.message : 'The label reader didn’t load. Check your connection and try again.');
      setStep('error');
    }
  }, []);

  const start = async (img: Photo) => {
    if (!here) {
      if (settings?.consented) read(img, settings);
      else setStep('consent');
    } else if (await askBeforeLabelReader()) setStep('download');
    else read(img, null);
  };

  const pick = async (from: 'camera' | 'library') => {
    // Small print needs more detail than a meal does.
    const img = await pickPhoto(from, here ? 2000 : 1400);
    if (!img) return;
    setPhoto(img);
    start(img);
  };

  const typeIt = () => {
    runId.current++;
    router.replace({ pathname: '/my-food', params: { kind: 'food', ...(day ? { day } : null) } });
  };

  const checked = async (food: MyFood) => {
    const named = food.name || 'Packaged food';
    const items = food.items.map((i) => ({
      ...i,
      name: named,
      source: 'label' as const,
      sourceLabel: 'its label, checked by you',
      ...(label.servingText ? { note: `1 serving is ${label.servingText}.` } : null),
      ...(i.grams === 100 && !label.servingSize ? { portions: [{ label: '100 g', grams: 100 }] } : null),
      guess: true, // shows the sizes without opening the row
    }));
    if (food.name) await keep(food);
    const small = photo && (await prepareImage(closeUp ?? photo.uri).catch(() => null));
    setDraft({ items, photo: small ?? undefined });
    router.replace({ pathname: '/scan', params: day ? { day } : {} });
  };

  const title = <Stack.Screen options={{ title: step === 'check' ? 'Check the numbers' : 'Nutrition label' }} />;

  if (settings && !here && !settings.online) return <NeedsKeyScreen />;

  if (step === 'consent' && settings) {
    return (
      <ConsentScreen
        provider={settings.provider}
        onAgree={() => {
          const s = { ...settings, consented: true };
          setSettings(s);
          if (photo) read(photo, s);
        }}
        onDecline={() => setStep('pick')}
      />
    );
  }

  const preview = photo && <Image source={{ uri: photo.uri }} style={styles.preview} contentFit="cover" accessibilityLabel="Your photo" />;

  if (step === 'download' && photo) {
    return (
      <Screen edges={['bottom']}>
        {title}
        {preview}
        <View style={{ gap: Spacing.one }}>
          <ThemedText style={styles.heading}>Set up label reading?</ThemedText>
          <ThemedText themeColor="textSecondary">
            It’s a one-time download of about {LABEL_READER_MB} MB. After that, labels are read on this device, even offline, and never uploaded.
          </ThemedText>
        </View>
        <Button title={`Download (${LABEL_READER_MB} MB)`} onPress={() => read(photo, null)} />
        <Button title="Type the numbers instead" variant="secondary" onPress={typeIt} />
      </Screen>
    );
  }

  if (step === 'reading') {
    return (
      <Screen edges={['bottom']}>
        {title}
        {preview}
        <View style={styles.status} accessibilityLiveRegion="polite">
          {progress && progress.loaded < progress.total ? (
            <>
              <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
                <View style={[styles.bar, { backgroundColor: theme.accent, width: `${(100 * progress.loaded) / progress.total}%` }]} />
              </View>
              <ThemedText style={{ fontWeight: 600 }}>
                Setting up label reading · {Math.round(progress.loaded / 1e6)} of {Math.round(progress.total / 1e6)} MB
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                First time only.
              </ThemedText>
            </>
          ) : (
            <>
              <ActivityIndicator size="large" color={theme.accent} />
              <ThemedText style={{ fontWeight: 600 }}>Reading the label…</ThemedText>
            </>
          )}
        </View>
        <Button title="Type the numbers instead" variant="secondary" onPress={typeIt} />
      </Screen>
    );
  }

  if (step === 'error') {
    return (
      <Screen edges={['bottom']}>
        {title}
        {preview}
        <Notice tone="warning">{error}</Notice>
        <Button title="Try another photo" onPress={() => setStep('pick')} />
        <Button title="Type the numbers instead" variant="secondary" onPress={typeIt} />
      </Screen>
    );
  }

  if (step === 'check' && photo) {
    return (
      <>
        {title}
        <FoodForm
          label={label}
          suggestedName={name}
          onChecked={checked}
          top={
            <>
              <Image source={{ uri: closeUp ?? photo.uri }} style={[styles.closeUp, { backgroundColor: theme.backgroundElement }]} contentFit="contain" accessibilityLabel="The label in your photo" />
              <ThemedText themeColor="textSecondary">Compare these with the label and fix anything that’s off.</ThemedText>
            </>
          }
          bottom={<Button title="Try another photo" variant="ghost" onPress={() => setStep('pick')} />}
        />
      </>
    );
  }

  return (
    <Screen edges={['bottom']}>
      {title}
      <ThemedText themeColor="textSecondary">Fill the frame with the nutrition table, hold steady and avoid glare.</ThemedText>
      <Button title="Take a photo" onPress={() => pick('camera')} disabled={!settings} />
      <Button title="Choose a photo" variant="secondary" onPress={() => pick('library')} disabled={!settings} />
      <Button title="Type the numbers instead" variant="ghost" onPress={typeIt} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  preview: { width: '100%', aspectRatio: 4 / 3, maxHeight: 340, borderRadius: 20 },
  closeUp: { width: '100%', height: 300, borderRadius: 16 },
  heading: { fontSize: 22, fontWeight: 700 },
  status: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.three },
  track: { width: '100%', height: 8, borderRadius: 4, overflow: 'hidden' },
  bar: { height: 8, borderRadius: 4 },
});
