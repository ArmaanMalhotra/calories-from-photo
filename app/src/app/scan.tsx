import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ConsentScreen, NeedsKeyScreen } from '@/components/consent';
import { MealEditor, MealTotals } from '@/components/meal-editor';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, Notice, Screen, SectionTitle } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Alert } from '@/lib/alert';
import { analyzeMeal, applyFollowUps } from '@/lib/ai/pipeline';
import { AiError, PROVIDERS } from '@/lib/ai/providers';
import type { AiFollowUp } from '@/lib/ai/schema';
import { eatenAtFor, getRecentMeals, relogMeal, saveMeal, type MealSummary } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import { persistPhoto, prepareImage } from '@/lib/image';
import type { MealItem } from '@/lib/nutrition';
import { loadAiSettings, type AiSettings } from '@/lib/settings';

type Step = 'pick' | 'consent' | 'analyzing' | 'questions' | 'review' | 'error';

export default function ScanScreen() {
  const db = useDb();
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
  const [recent, setRecent] = useState<MealSummary[]>([]);
  const runId = useRef(0);

  useFocusEffect(
    useCallback(() => {
      loadAiSettings().then(setSettings);
      getRecentMeals(db).then(setRecent);
    }, [db])
  );

  const dayParams = day ? { day } : {};

  const logAgain = (m: MealSummary) => {
    Alert.alert(`Log “${m.name}” again?`, `${Math.round(m.kcal)} kcal, same foods and portions. You can edit it afterwards.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log it',
        onPress: async () => {
          try {
            await relogMeal(db, m.id, eatenAtFor(day));
            router.back();
          } catch (e: any) {
            Alert.alert('Couldn’t save', String(e?.message ?? e));
          }
        },
      },
    ]);
  };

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
    if (!settings?.ready) return;
    if (!settings.consented) setStep('consent');
    else run();
  };

  const run = async () => {
    if (!settings?.ready) return;
    const id = ++runId.current;
    setStep('analyzing');
    setError(null);
    try {
      const result = await analyzeMeal({
        provider: settings.provider,
        model: settings.model,
        apiKey: settings.apiKey ?? '',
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

  if (settings && !settings.ready && step !== 'pick') return <NeedsKeyScreen />;

  if (step === 'consent' && settings) {
    return (
      <ConsentScreen
        provider={settings.provider}
        onAgree={() => {
          setSettings({ ...settings, consented: true });
          run();
        }}
        onDecline={() => setStep('pick')}
      />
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
        {(error.kind === 'auth' || (error.kind === 'rate_limit' && settings?.provider === 'free')) && (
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
  const noKey = settings != null && !settings.ready;
  return (
    <Screen edges={['bottom']}>
      {noKey && (
        <Notice tone="warning">
          {settings ? PROVIDERS[settings.provider].name : 'This AI service'} needs your API key for photo and text
          estimates.{' '}
          <ThemedText
            type="linkPrimary"
            onPress={() => {
              router.back();
              router.push('/settings');
            }}>
            Add it in Settings
          </ThemedText>
          , or switch back to the free built-in AI there. Barcode scanning and “log again” work without one.
        </Notice>
      )}
      {photo ? (
        <View>
          <Image source={{ uri: photo.uri }} style={styles.preview} contentFit="cover" />
          <Pressable onPress={() => setPhoto(null)} accessibilityRole="button" style={{ marginTop: Spacing.two }}>
            <ThemedText type="linkPrimary">Remove photo</ThemedText>
          </Pressable>
        </View>
      ) : (
        <View style={{ gap: Spacing.two }}>
          <Button title="📷  Take a photo" onPress={() => pickPhoto('camera')} disabled={noKey} />
          <Button title="🖼️  Choose from library" variant="secondary" onPress={() => pickPhoto('library')} disabled={noKey} />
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
        disabled={!settings || noKey || (!photo && !note.trim())}
      />
      {settings && !noKey && (
        <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
          Using {PROVIDERS[settings.provider].name} · change in Settings
        </ThemedText>
      )}

      {!photo && (
        <>
          <SectionTitle>Packaged food</SectionTitle>
          <View style={styles.row}>
            <Button
              title="▥  Scan barcode"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => router.push({ pathname: '/barcode', params: dayParams })}
            />
            <Button
              title="📋  Nutrition label"
              variant="secondary"
              style={{ flex: 1 }}
              disabled={noKey}
              onPress={() => router.push({ pathname: '/label', params: dayParams })}
            />
          </View>
        </>
      )}

      {!photo && recent.length > 0 && (
        <>
          <SectionTitle>Log again</SectionTitle>
          <Card style={{ paddingVertical: Spacing.one }}>
            {recent.map((m, i) => (
              <Pressable
                key={m.id}
                accessibilityRole="button"
                accessibilityHint="Logs this meal again with the same portions"
                onPress={() => logAgain(m)}
                style={({ pressed }) => [
                  styles.recentRow,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                  pressed && { opacity: 0.6 },
                ]}>
                {m.photoUri ? (
                  <Image source={{ uri: m.photoUri }} style={styles.recentThumb} contentFit="cover" />
                ) : (
                  <View style={[styles.recentThumb, { backgroundColor: theme.backgroundSelected }]} />
                )}
                <ThemedText style={{ flex: 1 }} numberOfLines={1}>
                  {m.name}
                </ThemedText>
                <ThemedText themeColor="textSecondary">{Math.round(m.kcal)} kcal</ThemedText>
                <ThemedText style={{ color: theme.accent, fontWeight: 700, fontSize: 20 }}>＋</ThemedText>
              </Pressable>
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  preview: { width: '100%', aspectRatio: 4 / 3, borderRadius: 16 },
  previewSmall: { width: '100%', height: 160, borderRadius: 16 },
  option: { borderWidth: 1, borderRadius: 12, paddingVertical: Spacing.two + 2, paddingHorizontal: Spacing.three },
  mealName: { fontSize: 24, fontWeight: 700 },
  row: { flexDirection: 'row', gap: Spacing.two },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two + 2 },
  recentThumb: { width: 36, height: 36, borderRadius: 8 },
});
