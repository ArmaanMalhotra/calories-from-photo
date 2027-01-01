/** Progress: how the last seven days went, with earlier weeks a tap away. */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { WeekCaloriesChart } from '@/components/charts';
import { PeriodNav } from '@/components/period-nav';
import { ThemedText } from '@/components/themed-text';
import { Button, Card } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useProfile } from '@/hooks/use-profile';
import { useTheme } from '@/hooks/use-theme';
import { addDays, dayKey, getDailyTotals, getPastMeals } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import { canSharePicture } from '@/lib/share-picture';
import { changeFrom, mayShareCalories, oftenLogged, prettyDay, summariseWeek, weekNotes, type WeekSummary } from '@/lib/week';

const NAMES = { protein: 'Protein', carbs: 'Carbs', fat: 'Fat' } as const;

export function WeekCard() {
  const db = useDb();
  const theme = useTheme();
  const { profile } = useProfile();
  const target = profile?.targets.kcal ?? null;
  const [back, setBack] = useState(0);
  const [seen, setSeen] = useState<{ end: string; week: WeekSummary; change: number | null; often: { name: string; times: number }[] } | null>(null);

  const load = useCallback(async () => {
    const today = dayKey();
    const end = addDays(today, -7 * back);
    const [totals, meals] = await Promise.all([getDailyTotals(db, addDays(end, -13), end), getPastMeals(db, addDays(end, -6))]);
    const week = summariseWeek(totals, end, today, target);
    setSeen({ end, week, change: changeFrom(summariseWeek(totals, addDays(end, -7), today, target), week), often: oftenLogged(meals, end, 1) });
  }, [db, back, target]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  if (!seen) return <Card style={{ minHeight: 320 }}>{null}</Card>;
  const { end, week, change, often } = seen;
  const a = week.average;
  // Comparing weeks and counting days on target are left out for the same people as calories in pictures.
  const compare = mayShareCalories(profile);
  const facts = [
    ...weekNotes(week),
    compare && change != null
      ? Math.abs(change) < 50
        ? 'About the same calories a day as the week before.'
        : `${Math.abs(change).toLocaleString()} kcal a day ${change > 0 ? 'more' : 'less'} than the week before.`
      : null,
    compare && week.near != null && week.counted > 1 ? `Close to your target on ${week.near} of ${week.counted} days.` : null,
    often[0] ? `Logged most: ${often[0].name}, ${often[0].times} times.` : null,
  ].filter((f) => f !== null);

  return (
    <Card style={{ gap: Spacing.three }}>
      <PeriodNav
        unit="week"
        label={back === 0 ? 'Last 7 days' : `${prettyDay(addDays(end, -6), false)} – ${prettyDay(end, false)}`}
        onBack={() => setBack((b) => b + 1)}
        onNext={back > 0 ? () => setBack((b) => b - 1) : undefined}
      />
      <WeekCaloriesChart
        key={end}
        days={week.days}
        target={target}
        caption={
          a
            ? `Average ${a.kcal.toLocaleString()} kcal on ${week.counted} day${week.counted === 1 ? '' : 's'}${week.leftOutToday ? ', without today' : ''}`
            : back === 0
              ? 'Nothing logged this week yet'
              : 'Nothing logged that week'
        }
      />
      {a && (
        <View style={styles.macros}>
          {(['protein', 'carbs', 'fat'] as const).map((m) => (
            <View key={m} style={{ flex: 1 }}>
              <ThemedText style={styles.value}>{a.macros ? `${a.macros[m]} g` : '–'}</ThemedText>
              <View style={styles.name}>
                <View style={[styles.dot, { backgroundColor: theme[m] }]} />
                <ThemedText type="small" themeColor="textSecondary">
                  {NAMES[m]}{a.macros ? '' : ' not known'}
                </ThemedText>
              </View>
            </View>
          ))}
        </View>
      )}
      {facts.length > 0 && (
        <View style={{ gap: 2 }}>
          {facts.map((f) => (
            <ThemedText key={f} type="small">
              {f}
            </ThemedText>
          ))}
        </View>
      )}
      {canSharePicture && a && (
        <Button title="Share as a picture" variant="secondary" onPress={() => router.push({ pathname: '/share', params: { end } })} />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  macros: { flexDirection: 'row', gap: Spacing.two },
  value: { fontSize: 20, lineHeight: 26, fontWeight: 700 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
