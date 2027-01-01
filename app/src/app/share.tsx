/** A day or a week as a picture, to send to someone. Made on this device; nothing is uploaded. */
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, View } from 'react-native';

import { PeriodNav } from '@/components/period-nav';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Choice, Notice, Screen, Switch } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useProfile } from '@/hooks/use-profile';
import { useTheme } from '@/hooks/use-theme';
import { Alert } from '@/lib/alert';
import { addDays, dayKey, getDailyTotals, getMealsForDay, type MealSummary } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import { dayPicture, describePicture, weekPicture } from '@/lib/share-content';
import { canSharePicture, drawPicture, sharesDirectly } from '@/lib/share-picture';
import { mayShareCalories, prettyDay, summariseWeek, weekEnding, type WeekSummary } from '@/lib/week';

interface Found {
  key: string;
  meals: MealSummary[];
  week: WeekSummary | null;
}

export default function ShareScreen() {
  const db = useDb();
  const { profile } = useProfile();
  const params = useLocalSearchParams<{ end?: string }>();
  const today = dayKey();
  const given = params.end && /^\d{4}-\d{2}-\d{2}$/.test(params.end) && params.end <= today ? params.end : today;
  const allowed = mayShareCalories(profile);
  const target = profile?.targets.kcal ?? null;

  const [kind, setKind] = useState<'week' | 'day'>('week');
  const [end, setEnd] = useState(given);
  const [day, setDay] = useState(given);
  const [showCalories, setShowCalories] = useState(true);
  const [showPhotos, setShowPhotos] = useState(true);
  const [found, setFound] = useState<Found | null>(null);
  const [picture, setPicture] = useState<{ key: string; uri: string; photos: number; share: () => Promise<boolean> } | null>(null);
  const [failed, setFailed] = useState(false);

  const key = kind === 'week' ? `week ${end}` : `day ${day}`;
  const calories = allowed && showCalories;

  useEffect(() => {
    let active = true;
    const read = async (): Promise<Found> => {
      if (kind === 'day') return { key, meals: await getMealsForDay(db, day), week: null };
      const [meals, totals] = await Promise.all([
        Promise.all(weekEnding(end).map((d) => getMealsForDay(db, d))),
        getDailyTotals(db, addDays(end, -6), end),
      ]);
      return { key, meals: meals.flat(), week: summariseWeek(totals, end, dayKey(), target) };
    };
    read().then((f) => active && setFound(f));
    return () => {
      active = false;
    };
  }, [db, kind, end, day, key, target]);

  const ready = found?.key === key ? found : null;
  const content = useMemo(
    () => (!ready?.meals.length ? null : ready.week ? weekPicture(ready.week, ready.meals, calories, target) : dayPicture(ready.meals, dayKey(), calories)),
    [ready, calories, target]
  );
  const drawKey = `${key} ${calories} ${showPhotos}`;

  useEffect(() => {
    if (!content) return;
    let active = true;
    drawPicture(showPhotos ? content : { ...content, photos: [] })
      .catch(() => null)
      .then((p) => {
        if (!active) return;
        setFailed(!p);
        setPicture(p && { ...p, key: drawKey });
      });
    return () => {
      active = false;
    };
  }, [content, showPhotos, drawKey]);

  const current = picture?.key === drawKey ? picture : null;
  const share = async () => {
    try {
      await current?.share();
    } catch {
      Alert.alert('That didn’t work', 'You can also press and hold the picture, or right-click it, to save it.');
    }
  };

  if (!canSharePicture) {
    return (
      <Screen edges={['bottom']}>
        <Notice>Pictures can be made in the web version for now.</Notice>
      </Screen>
    );
  }

  return (
    <Screen edges={['bottom']}>
      <Choice
        options={[
          { value: 'week', label: 'Week' },
          { value: 'day', label: 'Day' },
        ]}
        value={kind}
        onChange={setKind}
      />
      {kind === 'week' ? (
        <PeriodNav
          unit="week"
          label={end === today ? 'Last 7 days' : `${prettyDay(addDays(end, -6), false)} – ${prettyDay(end, false)}`}
          onBack={() => setEnd(addDays(end, -7))}
          onNext={end < today ? () => setEnd(addDays(end, 7) > today ? today : addDays(end, 7)) : undefined}
        />
      ) : (
        <PeriodNav
          unit="day"
          label={day === today ? 'Today' : prettyDay(day)}
          onBack={() => setDay(addDays(day, -1))}
          onNext={day < today ? () => setDay(addDays(day, 1)) : undefined}
        />
      )}

      {ready && !content ? (
        <Card style={{ minHeight: 160, alignItems: 'center', justifyContent: 'center' }}>
          <ThemedText themeColor="textSecondary">Nothing logged {kind === 'week' ? 'that week' : 'that day'}.</ThemedText>
        </Card>
      ) : failed ? (
        <Notice tone="warning">This browser couldn’t make the picture.</Notice>
      ) : picture && content ? (
        <Preview uri={picture.uri} label={describePicture(content, current?.photos ?? 0)} faded={!current} />
      ) : (
        <View style={{ minHeight: 360, justifyContent: 'center' }}>
          <ActivityIndicator />
        </View>
      )}

      {content && !failed && (
        <>
          {(allowed || content.photos.length > 0) && (
            <Card style={{ gap: Spacing.three }}>
              {allowed && <Switch label="Show calories" on={showCalories} onPress={() => setShowCalories((v) => !v)} />}
              {content.photos.length > 0 && <Switch label="Show photos" on={showPhotos} onPress={() => setShowPhotos((v) => !v)} />}
            </Card>
          )}
          <Button title={sharesDirectly() ? 'Share picture' : 'Save picture'} onPress={share} loading={!current} />
          <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
            Made on this device. Nobody sees it until you send it. Your weight is never in it.
          </ThemedText>
        </>
      )}
    </Screen>
  );
}

function Preview({ uri, label, faded }: { uri: string; label: string; faded: boolean }) {
  const theme = useTheme();
  const [ratio, setRatio] = useState(1);
  useEffect(() => {
    Image.getSize(uri, (w, h) => setRatio(w / h));
  }, [uri]);
  return (
    <Image
      source={{ uri }}
      accessibilityLabel={label}
      resizeMode="contain"
      style={{ width: '100%', maxWidth: 440, alignSelf: 'center', aspectRatio: ratio, borderRadius: 20, borderWidth: 1, borderColor: theme.border, opacity: faded ? 0.5 : 1 }}
    />
  );
}
