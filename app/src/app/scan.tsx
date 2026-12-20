import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { MealEditor, MealTotals } from '@/components/meal-editor';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, Notice, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { analyzeMeal, applyFollowUps } from '@/lib/ai/pipeline';
import { AiError, PROVIDERS } from '@/lib/ai/providers';
import type { AiFollowUp } from '@/lib/ai/schema';
import { saveMeal } from '@/lib/db';
import { persistPhoto, prepareImage } from '@/lib/image';
import type { MealItem } from '@/lib/nutrition';
import { loadAiSettings, setConsent, type AiSettings } from '@/lib/settings';

type Step = 'pick' | 'consent' | 'analyzing' | 'questions' | 'review' | 'error';

/** If the user is viewing a past day, log the meal at noon on that day. */
function eatenAtFor(day?: string) {
  if (!day) return new Date();
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

export default function ScanScreen() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const { day } = useLocalSearchParams<{ day?: string }>();

  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [step, setStep] = useState<Step>('pick');
  const [photo, setPhoto] = useState<{ uri: string; base64: string } | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<{ message: string; kind?: string } | null>(null);
  const [mealName, setMealName] = useState('');
  const [baseItems, setBaseItems] = useState<MealItem[]>([]);
  const [followUps, setFollowUps] = useState<AiFollowUp[]>([]);
  const [choices, setChoices] = useState<(number | null)[]>([]);
  const [items, setItems] = useState<MealItem[]>([]);
  const [saving, setSaving] = useState(false);
  const runId = useRef(0);

  useFocusEffect(
    useCallback(() => {
      loadAiSettings().then(setSettings);
    }, [])
  );

  const pickPhoto = async (source: 'camera' | 'library') => {
    try {
      let result: ImagePicker.ImagePickerResult;
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Camera access needed', 'Allow camera access in iPhone Settings to snap meals, or choose a photo instead.');
          return;
        }
        result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 });
      } else {
        result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
      }
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      setPhoto(await prepareImage(asset.uri, asset.width, asset.height));
    } catch (e: any) {
      Alert.alert('Couldn’t open that photo', String(e?.message ?? e));
    }
  };

  const start = () => {
    if (!settings?.apiKey) return;
    if (!settings.consented) setStep('consent');
    else run();
  };

  const run = async () => {
    if (!settings?.apiKey) return;
    const id = ++runId.current;
    setStep('analyzing');
    setError(null);
    try {
      const result = await analyzeMeal({
        provider: settings.provider,
        model: settings.model,
        apiKey: settings.apiKey,
        imageBase64: photo?.base64,
        note,
      });
      if (id !== runId.current) return; // user went back
      setMealName(result.mealName);
      setBaseItems(result.items);
      setFollowUps(result.followUps);
      // Pre-select the first (most likely) answer for each question.
      const defaults = result.followUps.map(() => 0);
      setChoices(defaults);
      if (result.followUps.length > 0) {
        setStep('questions');
      } else {
        setItems(result.items);
        setStep('review');
      }
    } catch (e: any) {
      if (id !== runId.current) return;
      setError({ message: e instanceof AiError ? e.message : `Something went wrong: ${e?.message ?? e}`, kind: e?.kind });
      setStep('error');
    }
  };

  const save = async () => {
    if (items.length === 0) {
      Alert.alert('Nothing to save', 'Add at least one food.');
      return;
    }
    setSaving(true);
    try {
      const photoUri = photo ? persistPhoto(photo.uri) : null;
      await saveMeal(db, {
        name: mealName.trim() || 'Meal',
        items: items.filter((i) => i.grams > 0),
        photoUri,
        eatenAt: eatenAtFor(day),
        provider: settings ? `${settings.provider}:${settings.model}` : undefined,
      });
      router.back();
    } catch (e: any) {
      Alert.alert('Couldn’t save', String(e?.message ?? e));
    } finally {
      setSaving(false);
    }
  };

  // ---------- Render ----------

  if (settings && !settings.apiKey) {
    return (
      <Screen edges={['bottom']}>
        <Card>
          <ThemedText type="smallBold">One-time setup</ThemedText>
          <ThemedText>
            To recognise food, this app uses an AI service with your own key. Google Gemini has a free tier. Takes about
            two minutes.
          </ThemedText>
        </Card>
        <Button
          title="Add an AI key in Settings"
          onPress={() => {
            router.back();
            router.push('/settings');
          }}
        />
      </Screen>
    );
  }

  if (step === 'consent' && settings) {
    const p = PROVIDERS[settings.provider];
    return (
      <Screen edges={['bottom']}>
        <ThemedText type="subtitle" style={{ fontSize: 26, lineHeight: 32 }}>
          Before your first scan
        </ThemedText>
        <Card>
          <ThemedText>
            To identify your food, this app sends <ThemedText style={{ fontWeight: 700 }}>the meal photo</ThemedText> and
            any note you type to <ThemedText style={{ fontWeight: 700 }}>{p.company}</ThemedText> ({p.name}), using your
            own API key.
          </ThemedText>
          <ThemedText>
            Nothing else is sent: not your name, age, weight, goals or food history. Those stay on this phone.
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {p.privacyNote}
          </ThemedText>
        </Card>
        <Button
          title={`I agree — send photos to ${p.company}`}
          onPress={async () => {
            await setConsent(true);
            setSettings({ ...settings, consented: true });
            run();
          }}
        />
        <Button title="Not now" variant="ghost" onPress={() => setStep('pick')} />
      </Screen>
    );
  }

  if (step === 'analyzing') {
    return (
      <Screen edges={['bottom']}>
        {photo && <Image source={{ uri: photo.uri }} style={styles.preview} contentFit="cover" />}
        <View style={{ alignItems: 'center', gap: Spacing.two, marginTop: Spacing.three }}>
          <ActivityIndicator size="large" />
          <ThemedText>Identifying foods and estimating portions…</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Usually takes 3–10 seconds
          </ThemedText>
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
        {photo && <Image source={{ uri: photo.uri }} style={styles.preview} contentFit="cover" />}
        <Notice tone="danger">{error.message}</Notice>
        <Button title="Try again" onPress={run} />
        {error.kind === 'auth' && (
          <Button
            title="Open Settings"
            variant="secondary"
            onPress={() => {
              router.back();
              router.push('/settings');
            }}
          />
        )}
        <Button title="Back" variant="ghost" onPress={() => setStep('pick')} />
      </Screen>
    );
  }

  if (step === 'questions') {
    return (
      <Screen edges={['bottom']}>
        {photo && <Image source={{ uri: photo.uri }} style={styles.previewSmall} contentFit="cover" />}
        <ThemedText type="subtitle" style={{ fontSize: 24, lineHeight: 30 }}>
          {mealName}
        </ThemedText>
        <ThemedText themeColor="textSecondary">Quick questions so the estimate is more accurate:</ThemedText>
        {followUps.map((f, qi) => (
          <Card key={qi}>
            <ThemedText style={{ fontWeight: 600 }}>{f.question}</ThemedText>
            <View style={{ gap: Spacing.two }}>
              {f.options.map((o, oi) => {
                const selected = choices[qi] === oi;
                return (
                  <Pressable
                    key={oi}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => setChoices((c) => c.map((v, i) => (i === qi ? oi : v)))}
                    style={[
                      styles.option,
                      {
                        backgroundColor: selected ? theme.text : theme.background,
                        borderColor: selected ? theme.text : theme.border,
                      },
                    ]}>
                    <ThemedText style={{ color: selected ? theme.background : theme.text }}>{o.label}</ThemedText>
                  </Pressable>
                );
              })}
            </View>
          </Card>
        ))}
        <Button
          title="Continue"
          onPress={() => {
            setItems(applyFollowUps(baseItems, followUps, choices));
            setStep('review');
          }}
        />
      </Screen>
    );
  }

  if (step === 'review') {
    return (
      <Screen edges={['bottom']}>
        {photo && <Image source={{ uri: photo.uri }} style={styles.previewSmall} contentFit="cover" />}
        <TextInput
          value={mealName}
          onChangeText={setMealName}
          style={[styles.mealName, { color: theme.text }]}
          accessibilityLabel="Meal name"
        />
        <MealTotals items={items} />
        <Notice>
          Check the portions — AI photo estimates are often 20–40% off, and usually too low. Adjust grams if something
          looks wrong.
        </Notice>
        <MealEditor items={items} onChange={setItems} />
        <Button title="Save meal" onPress={save} loading={saving} />
        <Button title="Start over" variant="ghost" onPress={() => setStep('pick')} />
      </Screen>
    );
  }

  // step === 'pick'
  return (
    <Screen edges={['bottom']}>
      {photo ? (
        <View>
          <Image source={{ uri: photo.uri }} style={styles.preview} contentFit="cover" />
          <Pressable onPress={() => setPhoto(null)} accessibilityRole="button" style={{ marginTop: Spacing.two }}>
            <ThemedText type="linkPrimary">Remove photo</ThemedText>
          </Pressable>
        </View>
      ) : (
        <View style={{ gap: Spacing.two }}>
          <Button title="📷  Take a photo" onPress={() => pickPhoto('camera')} />
          <Button title="🖼️  Choose from library" variant="secondary" onPress={() => pickPhoto('library')} />
        </View>
      )}

      <Field
        label={photo ? 'Anything the photo can’t show? (optional)' : 'Or describe what you ate'}
        value={note}
        onChangeText={setNote}
        placeholder={photo ? 'e.g. “cooked in butter”, “ate half”, “diet coke”' : 'e.g. “2 scrambled eggs and a slice of toast”'}
        multiline
        style={{ minHeight: 80, paddingTop: 12, textAlignVertical: 'top' }}
        maxLength={500}
      />

      <Button
        title="Estimate calories"
        onPress={start}
        disabled={!settings || (!photo && !note.trim())}
      />
      {settings && (
        <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
          Using {PROVIDERS[settings.provider].name} · change in Settings
        </ThemedText>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  preview: { width: '100%', aspectRatio: 4 / 3, borderRadius: 16 },
  previewSmall: { width: '100%', height: 160, borderRadius: 16 },
  option: { borderWidth: 1, borderRadius: 12, paddingVertical: Spacing.two + 2, paddingHorizontal: Spacing.three },
  mealName: { fontSize: 24, fontWeight: 700 },
});
