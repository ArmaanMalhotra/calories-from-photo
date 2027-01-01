/**
 * Turns a photo (or typed meal) into foods to check and save.
 * By default the photo is recognised on this device; an online AI is used if one is chosen in Settings.
 */
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ConsentScreen } from '@/components/consent';
import { FoodSearch } from '@/components/food-search';
import { countedSoFar } from '@/components/meal-editor';
import { MealReview } from '@/components/meal-review';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, Notice, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { openLog } from '@/hooks/use-log';
import { useMyFoods } from '@/hooks/use-my-foods';
import { useTheme } from '@/hooks/use-theme';
import { getUnsaved, useUnsaved } from '@/hooks/use-unsaved';
import { Alert } from '@/lib/alert';
import { analyzeMeal, applyFollowUps } from '@/lib/ai/pipeline';
import { AiError, PROVIDERS } from '@/lib/ai/providers';
import type { AiFollowUp } from '@/lib/ai/schema';
import { addDays, dayKey, eatenAtFor, getLastAmounts, saveMeal } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import { peekDraft, type Draft } from '@/lib/draft';
import { commonItems, named, type CommonFood } from '@/lib/foods';
import { persistPhoto } from '@/lib/image';
import { mealNameFor } from '@/lib/meal-name';
import { makeMeal, newId, PHOTO_NOTE, withLastAmount, type LastAmounts } from '@/lib/my-foods';
import { totalMacros, withMaybeAlso, type MealItem } from '@/lib/nutrition';
import { pickPhoto } from '@/lib/pick-photo';
import { settle } from '@/lib/shared-plate';
import { askBeforeDownload, recognisePhoto } from '@/lib/recognise';
import { RECOGNISER_MB, type Recognised, type RecogniserProgress } from '@/lib/recognise-types';
import { loadAiSettings, type AiSettings } from '@/lib/settings';

type Step = 'loading' | 'pick' | 'download' | 'recognising' | 'consent' | 'analyzing' | 'questions' | 'review' | 'error';

/** What's kept of an unsaved meal if the page is reloaded. Foods from the list are kept by name. */
interface Unsaved {
  photo?: { uri: string };
  example?: boolean;
  items: MealItem[];
  name: string | null;
  source: string;
  message: string | null;
  sure: boolean;
  guesses: string[];
  plate: string[];
}

const guessItems = (food: CommonFood, last: LastAmounts): MealItem[] => withLastAmount(commonItems(food, 1, 'low', PHOTO_NOTE), last).map((i) => ({ ...i, guess: true }));

export default function ScanScreen() {
  const db = useDb();
  const theme = useTheme();
  const { day } = useLocalSearchParams<{ day?: string }>();

  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [step, setStep] = useState<Step>('loading');
  const [photo, setPhoto] = useState<Draft['photo'] | null>(null);
  const [note, setNote] = useState('');
  const [progress, setProgress] = useState<RecogniserProgress | null>(null);
  const [guesses, setGuesses] = useState<CommonFood[]>([]);
  const [nearest, setNearest] = useState<CommonFood[]>([]);
  const [sure, setSure] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; kind?: string } | null>(null);
  /** null = follow the foods; a string = the person typed their own name. */
  const [ownName, setOwnName] = useState<string | null>(null);
  const [baseItems, setBaseItems] = useState<MealItem[]>([]);
  const [followUps, setFollowUps] = useState<AiFollowUp[]>([]);
  const [choices, setChoices] = useState<(number | null)[]>([]);
  const [items, setItems] = useState<MealItem[]>([]);
  const [source, setSource] = useState('search');
  const [saving, setSaving] = useState(false);
  const [example, setExample] = useState(!!peekDraft()?.example);
  const [favourite, setFavourite] = useState(false);
  const { keep, last, mine } = useMyFoods();
  const runId = useRef(0);
  /** Other foods the photo seems to show; 'looking' while that's being worked out. */
  const [plate, setPlate] = useState<CommonFood[] | 'looking'>([]);
  /** Once someone changes anything, the main food is theirs and stays put. */
  const [touched, setTouched] = useState(false);
  const isTouched = useRef(false);
  const touch = (on: boolean) => {
    isTouched.current = on;
    setTouched(on);
  };
  const stopLooking = useRef<(() => void) | undefined>(undefined);
  /** What the closer look finds, for a save that's waiting for it. */
  const looking = useRef<Promise<CommonFood[] | null>>(Promise.resolve(null));
  /** Counts changes, to notice one made while a save waits. */
  const changes = useRef(0);
  const [waiting, setWaiting] = useState(false);
  /** The plate may not be counted in full: ask once, then remember that there was more. */
  const [asking, setAsking] = useState(false);
  const [more, setMore] = useState(false);

  const recognise = useCallback(async (p: NonNullable<Draft['photo']>) => {
    const id = ++runId.current;
    setStep('recognising');
    setSource('device');
    setPlate([]);
    setAsking(false);
    setMore(false);
    isTouched.current = false;
    setTouched(false);
    let found: Recognised | null = null;
    try {
      found = await recognisePhoto(p.uri, (x) => id === runId.current && setProgress(x));
      if (id !== runId.current) return;
      setGuesses(found.guesses);
      setNearest(found.nearest ?? []);
      setSure(found.sure);
      setItems(found.guesses.length ? guessItems(found.guesses[0], await getLastAmounts(db, addDays(dayKey(), -90))) : []);
      setMessage(found.guesses.length ? null : 'We couldn’t spot any food in this photo. If there is some, pick the closest or search for it:');
    } catch {
      if (id !== runId.current) return;
      setMessage('Photo recognition didn’t load. Check your connection, or search for the food:');
    }
    setStep('review');
    if (!found?.lookCloser) return;
    stopLooking.current = found.stop;
    setPlate('looking');
    looking.current = found.lookCloser().catch(() => null);
    const foods = await looking.current;
    if (id !== runId.current) return;
    setPlate(foods ?? []);
    const main = foods?.[0];
    if (!main || found.sure || isTouched.current) return;
    // The whole photo alone was a toss-up, and its parts settle it better.
    const next = guessItems(main, await getLastAmounts(db, addDays(dayKey(), -90)));
    if (id !== runId.current || isTouched.current) return;
    setGuesses((all) => [main, ...all.filter((g) => g.id !== main.id)]);
    setItems(next);
  }, [db]);

  const analyze = useCallback(async (s: AiSettings, p: Draft['photo'] | null, text: string) => {
    const id = ++runId.current;
    setStep('analyzing');
    setError(null);
    setSource(`${s.provider}:${s.model}`);
    try {
      const r = await analyzeMeal({ provider: s.provider, model: s.model, apiKey: s.apiKey ?? '', imageBase64: p?.base64, note: text });
      if (id !== runId.current) return; // cancelled
      setOwnName(r.mealName);
      setBaseItems(r.items);
      setItems(r.items);
      setFollowUps(r.followUps);
      setChoices(r.followUps.map(() => 0)); // the first answer is the most likely
      setStep(r.followUps.length ? 'questions' : 'review');
    } catch (e: any) {
      if (id !== runId.current) return;
      setError({ message: e instanceof AiError ? e.message : `Something went wrong: ${e?.message ?? e}`, kind: e?.kind });
      setStep('error');
    }
  }, []);

  /** Sends the photo or text down the right path for the current settings. */
  const begin = useCallback(
    (s: AiSettings, p: Draft['photo'] | null, text: string) => {
      if (p && s.provider === 'device') askBeforeDownload().then((ask) => (ask ? setStep('download') : recognise(p)));
      else if (!s.ready) {
        // An AI service is chosen but has no key: the photo can still be logged by picking the food.
        setMessage(`${PROVIDERS[s.provider].name} needs a key before it can read photos. Add one in Settings, or search for the food:`);
        setStep('review');
      } else if (s.consented) analyze(s, p, text);
      else setStep('consent');
    },
    [analyze, recognise]
  );

  useEffect(() => {
    const draft = peekDraft();
    let active = true;
    loadAiSettings().then((s) => {
      if (!active) return;
      setSettings(s);
      const kept = draft ? null : getUnsaved<Unsaved>('scan');
      if (kept?.example) setExample(true);
      if (kept?.items.length) {
        setItems(kept.items);
        setPhoto(kept.photo ? { uri: kept.photo.uri, base64: kept.photo.uri.split(',')[1] ?? '' } : null);
        setOwnName(kept.name);
        setSource(kept.source);
        setMessage(kept.message);
        setSure(kept.sure);
        setGuesses(named(kept.guesses));
        setPlate(named(kept.plate));
        isTouched.current = true;
        setTouched(true);
        setStep('review');
      } else if (kept?.photo) {
        const p = { uri: kept.photo.uri, base64: kept.photo.uri.split(',')[1] ?? '' };
        setPhoto(p);
        begin(s, p, '');
      } else if (draft?.items) {
        setItems(draft.items);
        setPhoto(draft.photo ?? null);
        setStep('review');
      } else if (draft?.photo || draft?.note) {
        setPhoto(draft.photo ?? null);
        setNote(draft.note ?? '');
        begin(s, draft.photo ?? null, draft.note ?? '');
      } else setStep('pick');
    });
    const runs = runId;
    const stop = stopLooking;
    return () => {
      active = false;
      runs.current++; // ignore results that arrive after leaving
      stop.current?.();
    };
  }, [begin]);

  const choosePhoto = async (from: 'camera' | 'library') => {
    const p = await pickPhoto(from);
    if (!p || !settings) return;
    setPhoto(p);
    begin(settings, p, '');
  };

  const unsaved = useMemo<Unsaved | null>(
    () =>
      (step === 'review' && items.length) || photo
        ? {
            photo: photo ? { uri: photo.uri } : undefined,
            example,
            items,
            name: ownName,
            source,
            message,
            sure,
            guesses: guesses.map((g) => g.name),
            plate: plate === 'looking' ? [] : plate.map((g) => g.name),
          }
        : null,
    [step, items, photo, example, ownName, source, message, sure, guesses, plate]
  );
  useUnsaved('scan', unsaved);

  /** `open`: foods the photo may also show, which nobody has answered for. */
  const save = async (open: CommonFood[]) => {
    touch(true);
    setSaving(true);
    try {
      const kept = items.filter((i) => i.grams > 0).map(({ guess: _guess, ...i }) => i);
      if (!kept.length) return;
      const name = (ownName ?? mealNameFor(kept)).trim() || 'Meal';
      await saveMeal(db, {
        name,
        items: withMaybeAlso(kept, open.length ? open.map((g) => g.name) : null),
        photoUri: photo ? persistPhoto(photo.uri) : null,
        eatenAt: eatenAtFor(day),
        provider: source,
      });
      if (favourite) await keep(makeMeal(newId(), name, kept));
      router.dismissAll();
    } catch (e: any) {
      Alert.alert('Couldn’t save', String(e?.message ?? e));
    } finally {
      setSaving(false);
    }
  };

  const title = <Stack.Screen options={{ title: step === 'review' ? 'Check and save' : 'Log a meal' }} />;
  const preview = photo && <Image source={{ uri: photo.uri }} style={styles.preview} contentFit="cover" />;

  if (step === 'loading') {
    return (
      <Screen edges={['bottom']}>
        {title}
        <ActivityIndicator />
      </Screen>
    );
  }

  if (step === 'pick') {
    return (
      <Screen edges={['bottom']}>
        {title}
        <Button title="Take a photo" onPress={() => choosePhoto('camera')} />
        <Button title="Choose a photo" variant="secondary" onPress={() => choosePhoto('library')} />
        <Button title="Search or describe instead" variant="ghost" onPress={() => router.replace('/food')} />
      </Screen>
    );
  }

  if (step === 'download' && photo) {
    return (
      <Screen edges={['bottom']}>
        {title}
        {preview}
        <View style={{ gap: Spacing.one }}>
          <ThemedText style={styles.heading}>Set up photo recognition?</ThemedText>
          <ThemedText themeColor="textSecondary">
            It’s a one-time download of about {RECOGNISER_MB} MB, so Wi‑Fi is best. After that, photos are read on this device, even offline, and never uploaded.
          </ThemedText>
        </View>
        <Button title={`Download (${RECOGNISER_MB} MB)`} onPress={() => recognise(photo)} />
        <Button
          title="Search for the food instead"
          variant="secondary"
          onPress={() => {
            setMessage('Search for the food:');
            setStep('review');
          }}
        />
      </Screen>
    );
  }

  if (step === 'consent' && settings) {
    return (
      <ConsentScreen
        provider={settings.provider}
        onAgree={() => {
          const s = { ...settings, consented: true };
          setSettings(s);
          analyze(s, photo ?? null, note);
        }}
        onDecline={() => router.back()}
      />
    );
  }

  if (step === 'recognising' || step === 'analyzing') {
    const downloading = step === 'recognising' && progress?.stage === 'downloading' && progress.loaded < progress.total ? progress : null;
    return (
      <Screen edges={['bottom']}>
        {title}
        {preview}
        <View style={styles.status} accessibilityLiveRegion="polite">
          {downloading ? (
            <>
              <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
                <View style={[styles.bar, { backgroundColor: theme.accent, width: `${(100 * downloading.loaded) / downloading.total}%` }]} />
              </View>
              <ThemedText style={{ fontWeight: 600 }}>
                Setting up photo recognition · {Math.round(downloading.loaded / 1e6)} of {Math.round(downloading.total / 1e6)} MB
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
                First time only. After this, photos are read on your device and never uploaded.
              </ThemedText>
            </>
          ) : (
            <>
              <ActivityIndicator size="large" color={theme.accent} />
              <ThemedText style={{ fontWeight: 600 }}>Looking at your meal…</ThemedText>
            </>
          )}
        </View>
        {step === 'recognising' ? (
          <Button
            title="Search for it instead"
            variant="secondary"
            onPress={() => {
              runId.current++;
              setMessage('Search for the food:');
              setStep('review');
            }}
          />
        ) : (
          <Button title="Cancel" variant="ghost" onPress={() => router.back()} />
        )}
      </Screen>
    );
  }

  if (step === 'error' && error) {
    return (
      <Screen edges={['bottom']}>
        {title}
        {preview}
        <Notice tone="danger">{error.message}</Notice>
        <Button title="Try again" onPress={() => settings && analyze(settings, photo ?? null, note)} />
        <Button
          title="Search for the food instead"
          variant="secondary"
          onPress={() => {
            setMessage('Search for the food:');
            setStep('review');
          }}
        />
        {error.kind === 'auth' || error.kind === 'rate_limit' ? (
          <Button title="Open Settings" variant="ghost" onPress={() => router.dismissTo('/settings')} />
        ) : null}
      </Screen>
    );
  }

  if (step === 'questions') {
    return (
      <Screen edges={['bottom']}>
        {title}
        {preview}
        <ThemedText style={styles.heading}>{ownName}</ThemedText>
        {followUps.map((f, qi) => (
          <Card key={qi}>
            <ThemedText style={{ fontWeight: 600 }}>{f.question}</ThemedText>
            <View style={styles.wrap}>
              {f.options.map((o, oi) => (
                <GuessChip key={oi} label={o.label} selected={choices[qi] === oi} onPress={() => setChoices((c) => c.map((v, i) => (i === qi ? oi : v)))} />
              ))}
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

  // Review
  const chosen = items.find((i) => i.guess);
  const change = (next: MealItem[]) => {
    touch(true);
    changes.current++;
    setAsking(false);
    setItems(settle(next, items));
  };
  const pick = (food: CommonFood) => {
    const at = items.findIndex((i) => i.guess);
    const rest = items.filter((i) => !i.guess);
    const pos = at < 0 ? 0 : at;
    change([...rest.slice(0, pos), ...guessItems(food, last), ...rest.slice(pos)]);
  };
  const isChosen = (g: CommonFood) =>
    !!chosen && items.filter((i) => i.guess).map((i) => i.usdaId).join() === g.parts.map((p) => p.food.fdcId).join() && (g.parts.length > 1 || chosen.name === g.name);

  const listed = (g: CommonFood) => isChosen(g) || items.some((i) => i.name === g.name || (g.parts.length === 1 && i.usdaId === g.parts[0].food.fdcId));
  const others = plate === 'looking' ? [] : plate.filter((g) => !listed(g));
  // Adding a food is an answer; so is saying there was more.
  const answered = more || (items.length > 1 && items.some((i) => !i.guess));
  const pressSave = async () => {
    let open = others;
    if (plate === 'looking') {
      touch(true);
      setWaiting(true);
      const at = changes.current;
      open = ((await looking.current) ?? []).filter((g) => !listed(g));
      setWaiting(false);
      if (at !== changes.current) return;
    }
    if (open.length && !answered) setAsking(true);
    else await save(open);
  };
  const also = others.map((g) => ({ name: g.name, items: () => withLastAmount(commonItems(g, 1, 'low', PHOTO_NOTE), last) }));
  const suggestions = [...others, ...guesses.filter((g) => !isChosen(g) && !others.some((o) => o.id === g.id))];

  return (
    <>
      {title}
      <MealReview
        photoUri={photo?.uri}
        name={ownName ?? (items.length ? mealNameFor(items) : '')}
        onName={setOwnName}
        items={items}
        onItems={change}
        suggestions={suggestions}
        also={plate === 'looking' ? plate : also.length ? also : undefined}
        onNothingElse={() => {
          setPlate([]);
          setAsking(false);
        }}
        ask={
          asking && others.length
            ? {
                text: `${countedSoFar(items)} ${items.length === 1 ? 'is' : 'are'} counted. Was that everything?`,
                yes: `Yes, save ${Math.round(totalMacros(items).kcal)} kcal`,
                onYes: () => save([]),
                no: 'No, there was more',
                onNo: () => {
                  setMore(true);
                  setAsking(false);
                },
              }
            : undefined
        }
        // The answer may still change by itself, so don't let it be saved until it's settled or someone has chosen.
        wait={waiting ? 'Checking the rest of the photo…' : plate === 'looking' && !sure && !touched ? 'Looking closer…' : undefined}
        saveTitle={more && others.length && items.every((i) => i.guess) ? 'Save part' : 'Save'}
        onSave={pressSave}
        onRealMeal={
          example
            ? () => {
                router.dismissAll();
                openLog();
              }
            : undefined
        }
        saving={saving}
        favourite={favourite}
        onFavourite={example || mine.some((f) => f.name === (ownName ?? mealNameFor(items)).trim()) ? undefined : () => setFavourite(!favourite)}
        below={
          settings?.online && source.includes(':') ? (
            <Card>
              <Field
                label="Something wrong?"
                value={note}
                onChangeText={setNote}
                placeholder="e.g. “that’s tofu, cooked in butter”"
                maxLength={500}
              />
              <Button title="Ask the AI again" variant="secondary" disabled={!note.trim()} onPress={() => analyze(settings, photo ?? null, note)} />
            </Card>
          ) : null
        }>
        {message && (
          <Card>
            <ThemedText type="small">{message}</ThemedText>
            <FoodSearch
              suggestions={nearest}
              onPick={(hit) => {
                setItems([...items, ...hit.items()]);
                setMessage(null);
              }}
            />
          </Card>
        )}
        {guesses.length > 0 && (
          <View style={{ gap: Spacing.two }}>
            <ThemedText type="small" themeColor="textSecondary">
              {!sure && plate === 'looking' ? 'Looking closer. Or tap the closest match:' : `${sure ? 'Not right?' : 'We’re not certain.'} Tap the closest match to change it:`}
            </ThemedText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" style={styles.strip} contentContainerStyle={styles.stripContent}>
              {guesses.map((g) => (
                <GuessChip key={g.id} label={g.name} selected={isChosen(g)} onPress={() => pick(g)} />
              ))}
            </ScrollView>
          </View>
        )}
      </MealReview>
    </>
  );
}

function GuessChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      aria-checked={selected}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? theme.text : theme.backgroundElement, borderColor: selected ? theme.text : theme.border, opacity: pressed ? 0.6 : 1 },
      ]}>
      <ThemedText type="small" style={{ color: selected ? theme.background : theme.text, fontWeight: 600 }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  preview: { width: '100%', aspectRatio: 4 / 3, borderRadius: 20, maxHeight: 380 },
  status: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.three },
  track: { width: '100%', height: 8, borderRadius: 4, overflow: 'hidden' },
  bar: { height: 8, borderRadius: 4 },
  heading: { fontSize: 24, lineHeight: 30, fontWeight: 700 },
  // Runs edge to edge so it's clear there's more to scroll to.
  strip: { marginHorizontal: -Spacing.three },
  stripContent: { gap: Spacing.two, paddingHorizontal: Spacing.three },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
});
