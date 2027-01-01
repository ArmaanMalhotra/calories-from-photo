import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { BackupCard } from '@/components/backup-card';
import { InstallCard } from '@/components/install-card';
import { RecogniserDownload } from '@/components/recogniser-download';
import { ThemedText } from '@/components/themed-text';
import { TrackSettings } from '@/components/track-settings';
import { Button, Card, Choice, Field, Notice, Screen, SectionTitle } from '@/components/ui';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { useProfile } from '@/hooks/use-profile';
import { Alert } from '@/lib/alert';
import { analyzeMeal } from '@/lib/ai/pipeline';
import { AiError, availableProviders, PROVIDERS, type ProviderId } from '@/lib/ai/providers';
import { deleteAllData } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import { deleteAllPhotos } from '@/lib/image';
import { roundMacros, totalMacros } from '@/lib/nutrition';
import {
  getApiKey,
  getConsent,
  getModel,
  loadAiSettings,
  maskKey,
  readiness,
  setApiKey,
  setModel,
  setProvider,
  withdrawAllConsent,
  type AiSettings,
} from '@/lib/settings';

export default function SettingsScreen() {
  const db = useDb();
  const { profile, refresh } = useProfile();
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [keyDraft, setKeyDraft] = useState('');
  const [online, setOnline] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  const reload = useCallback(async () => setSettings(await loadAiSettings()), []);
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  if (!settings) return null;
  const p = PROVIDERS[settings.provider];

  const chooseProvider = async (id: ProviderId) => {
    await setProvider(id);
    setKeyDraft('');
    setTestResult(null);
    const apiKey = await getApiKey(id);
    setSettings({
      provider: id,
      model: await getModel(id),
      apiKey,
      consented: await getConsent(id),
      ...readiness(id, apiKey),
    });
  };

  const chooseModel = async (model: string) => {
    await setModel(settings.provider, model);
    setSettings({ ...settings, model });
  };

  const saveKey = async () => {
    await setApiKey(settings.provider, keyDraft);
    setKeyDraft('');
    setTestResult(null);
    await reload();
  };

  const testKey = async () => {
    if (!settings.ready) return;
    setTesting(true);
    setTestResult(null);
    try {
      // Text-only request: no photo is sent, so no consent is needed for this test.
      const r = await analyzeMeal({
        provider: settings.provider,
        model: settings.model,
        apiKey: settings.apiKey ?? '',
        note: 'one medium banana',
      });
      const kcal = roundMacros(totalMacros(r.items)).kcal;
      setTestResult({ ok: true, text: `It works! Test: “one medium banana” ≈ ${kcal} kcal.` });
    } catch (e: any) {
      setTestResult({ ok: false, text: e instanceof AiError ? e.message : String(e?.message ?? e) });
    } finally {
      setTesting(false);
    }
  };

  const confirmDeleteAll = () =>
    Alert.alert('Delete all data?', 'This removes your profile and every logged meal from this device. It can’t be undone, unless you’ve saved a copy of your log.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete everything',
        style: 'destructive',
        onPress: async () => {
          await deleteAllData(db);
          deleteAllPhotos();
          await refresh();
          router.navigate('/');
        },
      },
    ]);

  return (
    <Screen edges={['top']} contentStyle={{ paddingBottom: BottomTabInset + Spacing.five }}>
      <ThemedText accessibilityRole="header" style={{ fontSize: 30, lineHeight: 38, fontWeight: 800, letterSpacing: -0.5 }}>
        Settings
      </ThemedText>

      <SectionTitle>Daily target</SectionTitle>
      {profile ? (
        <Card>
          <ThemedText style={{ fontWeight: 700, fontSize: 20 }}>{profile.targets.kcal} kcal</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Protein {profile.targets.protein} g · Carbs {profile.targets.carbs} g · Fat {profile.targets.fat} g
          </ThemedText>
          <Button title="Change my target" variant="secondary" onPress={() => router.push('/onboarding')} />
        </Card>
      ) : (
        <Card>
          <ThemedText type="small" themeColor="textSecondary">
            You’re logging without a target. Five quick questions work out a daily one for you.
          </ThemedText>
          <Button title="Set a daily target" variant="secondary" onPress={() => router.push('/onboarding')} />
        </Card>
      )}

      <TrackSettings />

      <SectionTitle>Photo recognition</SectionTitle>
      {(online || settings.provider !== 'device') && (
        <Choice
          value={settings.provider}
          onChange={chooseProvider}
          options={availableProviders().map((id) => ({ value: id, label: PROVIDERS[id].shortName }))}
        />
      )}
      {settings.provider === 'device' ? (
        <Card>
          <ThemedText type="smallBold">Built in: private, free, no key</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Your photo is recognised on this device and never uploaded. It suggests the main food; you confirm it and set the
            amount.
          </ThemedText>
          <RecogniserDownload />
          {online ? (
            <ThemedText type="small" themeColor="textSecondary">
              An online AI above can list every food on the plate and estimate amounts, using your own key.
            </ThemedText>
          ) : (
            <Button title="Use an online AI instead" variant="ghost" onPress={() => setOnline(true)} />
          )}
        </Card>
      ) : p.needsKey ? (
        <>
          <Card>
            <ThemedText type="smallBold">{p.name} API key</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Current: {maskKey(settings.apiKey)} · {p.keyHint}
            </ThemedText>
            <Field
              value={keyDraft}
              onChangeText={setKeyDraft}
              placeholder="Paste your key here"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              style={{ flex: 0 }}
            />
            <View style={{ flexDirection: 'row', gap: Spacing.two }}>
              <Button title="Save key" onPress={saveKey} disabled={!keyDraft.trim()} style={{ flex: 1 }} />
              <Button title="Test" variant="secondary" onPress={testKey} disabled={!settings.ready} loading={testing} style={{ flex: 1 }} />
            </View>
            {testResult && <Notice tone={testResult.ok ? 'info' : 'danger'}>{testResult.text}</Notice>}
            <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(p.keyUrl)} hitSlop={8}>
              <ThemedText type="linkPrimary">Get a {p.company} key →</ThemedText>
            </Pressable>
            <ThemedText type="small" themeColor="textSecondary">
              {Platform.OS === 'web'
                ? `Your key is saved in this browser on this device only, and only ever sent to ${p.company}. Don’t use a shared computer.`
                : `Your key is stored in the iPhone Keychain and only ever sent to ${p.company}.`}
            </ThemedText>
          </Card>

          <ThemedText type="smallBold">Model</ThemedText>
          <Choice
            vertical
            value={settings.model}
            onChange={chooseModel}
            options={p.models.map((m) => ({ value: m.id, label: m.label }))}
          />
        </>
      ) : (
        <Card>
          <ThemedText type="smallBold">Free AI, no key needed</ThemedText>
          <ThemedText type="small">
            Scans use {p.models[0].label}. It’s shared by everyone using the app, so there’s a daily limit of about 10
            scans each, and on busy days it can run out early.
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            For unlimited scans, pick Gemini above and add your own key (Google has a free tier). Gemini is also usually
            more accurate.
          </ThemedText>
          <Button title="Test" variant="secondary" onPress={testKey} loading={testing} />
          {testResult && <Notice tone={testResult.ok ? 'info' : 'danger'}>{testResult.text}</Notice>}
        </Card>
      )}

      <BackupCard />
      <InstallCard />

      <SectionTitle>Privacy & data</SectionTitle>
      <Card>
        <ThemedText type="small">
          Your profile and food log are stored only on this device. There’s no account and no cloud. Meal photos stay
          here too, unless you choose an online AI above: then each photo you scan is sent to that company.
        </ThemedText>
        {settings.consented && (
          <Button
            title="Withdraw consent to send photos"
            variant="ghost"
            onPress={async () => {
              await withdrawAllConsent();
              await reload();
            }}
          />
        )}
        <Button title="Delete all my data" variant="danger" onPress={confirmDeleteAll} />
      </Card>

      <SectionTitle>About</SectionTitle>
      <Card>
        <ThemedText type="small">
          Calorie and nutrient numbers are estimates and can be 20–40% off. This app is not a medical device and does
          not give medical advice.
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Nutrition data: USDA FoodData Central (FNDDS 2021–2023 and SR Legacy), public domain. Open-source under the MIT licence.
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Version {Constants.expoConfig?.version ?? '—'}
        </ThemedText>
      </Card>
    </Screen>
  );
}
