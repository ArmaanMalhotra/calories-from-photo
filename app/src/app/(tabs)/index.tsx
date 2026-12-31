import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { LogButton } from '@/components/log-button';
import { LogNotices } from '@/components/log-notices';
import { DaySummary } from '@/components/progress';
import { QuickLog } from '@/components/quick-log';
import { SamplePhotos } from '@/components/sample-photos';
import { ExerciseCard, MoreNutrientsCard, WaterCard } from '@/components/track-cards';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Screen } from '@/components/ui';
import { WeekStrip } from '@/components/week-strip';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { openLog, setLogDay, whenMealLogged } from '@/hooks/use-log';
import { useProfile } from '@/hooks/use-profile';
import { useTheme } from '@/hooks/use-theme';
import { addDays, computeStreak, dayKey, getDayItems, getExtras, getLoggedDays, getMealsForDay, updateExtras, type MealSummary } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import { emptyExtras, type Extras } from '@/lib/extras';
import { defaultUnits } from '@/lib/goals';
import type { MealItem } from '@/lib/nutrition';

/** On the web the + sits in the tab bar; native tab bars can't hold it, so there it floats. */
const docked = Platform.OS === 'web';

function dayLabel(day: string) {
  const today = dayKey();
  if (day === today) return 'Today';
  if (day === addDays(today, -1)) return 'Yesterday';
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}

export default function TodayScreen() {
  const db = useDb();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { profile } = useProfile();
  /** null = today, so the screen rolls over at midnight. */
  const [picked, setPicked] = useState<string | null>(null);
  const [meals, setMeals] = useState<{ day: string; list: MealSummary[] } | null>(null);
  const [logged, setLogged] = useState<string[]>([]);
  const [items, setItems] = useState<MealItem[]>([]);
  const [extras, setExtras] = useState<Extras>(emptyExtras);
  const day = picked ?? dayKey();
  const isToday = day === dayKey();

  const load = useCallback(async () => {
    const [list, days, eaten, e] = await Promise.all([getMealsForDay(db, day), getLoggedDays(db), getDayItems(db, day), getExtras(db)]);
    setMeals({ day, list });
    setLogged(days);
    setItems(eaten);
    setExtras(e);
  }, [db, day]);
  useFocusEffect(
    useCallback(() => {
      setLogDay(picked ?? undefined);
      load();
      const stop = whenMealLogged(load);
      return () => {
        stop();
        setLogDay(undefined);
      };
    }, [load, picked])
  );

  const ready = meals?.day === day;
  const list = ready ? meals.list : [];
  const totals = list.reduce(
    (a, m) => ({ kcal: a.kcal + m.kcal, protein: a.protein + m.protein, carbs: a.carbs + m.carbs, fat: a.fat + m.fat }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 }
  );
  const range = list.length
    ? { low: Math.round(list.reduce((s, m) => s + m.kcalLow, 0)), high: Math.round(list.reduce((s, m) => s + m.kcalHigh, 0)) }
    : null;
  const streak = computeStreak(logged);
  const { track } = extras;
  const exercise = extras.exercise.filter((x) => x.day === day);
  const change = async (f: (e: Extras) => Extras) => setExtras(await updateExtras(db, f));
  const firstVisit = ready && logged.length === 0;

  // A blank beat beats a first screen that rearranges itself.
  if (!meals) return <View style={{ flex: 1, backgroundColor: theme.background }} />;

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <Screen edges={['top']} contentStyle={{ paddingBottom: BottomTabInset + (docked ? Spacing.four : 110) }}>
        <View style={styles.head}>
          <ThemedText accessibilityRole="header" style={styles.title}>
            {dayLabel(day)}
          </ThemedText>
          {streak > 0 && (
            <View style={[styles.streak, { backgroundColor: theme.backgroundElement }]} accessible accessibilityLabel={`${streak} day streak`}>
              <Icon name="flame" color={theme.streak} size={18} />
              <ThemedText style={{ fontWeight: 700 }}>{streak}</ThemedText>
            </View>
          )}
        </View>

        <LogNotices show="trouble" after={meals} />
        <WeekStrip selected={day} logged={new Set(logged)} onSelect={(d) => setPicked(d === dayKey() ? null : d)} />
        {firstVisit && (
          <Card style={{ gap: Spacing.three, padding: Spacing.four - 4 }}>
            <View style={{ gap: Spacing.one }}>
              <ThemedText style={{ fontSize: 20, fontWeight: 700 }}>Log your first meal</ThemedText>
              <ThemedText themeColor="textSecondary">Snap it, search it, or just type “2 eggs and toast”. Free, no account.</ThemedText>
            </View>
            <Button title="Log a meal" onPress={openLog} />
            <SamplePhotos />
          </Card>
        )}
        <DaySummary compact={firstVisit} totals={totals} range={range} targets={profile?.targets ?? null} exercise={track.exercise && track.eatBack ? exercise.reduce((s, x) => s + x.kcal, 0) : 0} />
        {!firstVisit && track.more && <MoreNutrientsCard items={items} />}
        {!firstVisit && track.water && (
          <WaterCard
            ml={extras.water[day] ?? 0}
            imperial={(profile?.units ?? defaultUnits()) === 'imperial'}
            onChange={(ml) => change((e) => ({ ...e, water: { ...e.water, [day]: Math.round(ml) } }))}
          />
        )}
        {!firstVisit && track.exercise && (
          <ExerciseCard list={exercise} day={picked ?? undefined} onRemove={(id) => change((e) => ({ ...e, exercise: e.exercise.filter((x) => x.id !== id) }))} />
        )}
        {isToday && !firstVisit && <QuickLog after={meals} onChange={load} />}
        <LogNotices show="reminder" after={meals} />

        {!profile && logged.length > 0 && (
          <Pressable accessibilityRole="button" onPress={() => router.push('/onboarding')} style={({ pressed }) => pressed && { opacity: 0.6 }}>
            <Card style={styles.goal}>
              <View style={{ flex: 1 }}>
                <ThemedText style={{ fontWeight: 700 }}>How much should you eat?</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Get a daily target from 5 quick questions.
                </ThemedText>
              </View>
              <Icon name="right" color={theme.text} />
            </Card>
          </Pressable>
        )}

        {ready && !firstVisit && (
          <View style={{ gap: Spacing.two + 2 }}>
            <ThemedText accessibilityRole="header" style={styles.section}>
              Meals
            </ThemedText>
            {list.length === 0 ? (
              <Card style={{ alignItems: 'center', paddingVertical: Spacing.four }}>
                <ThemedText themeColor="textSecondary">Nothing logged {isToday ? 'yet today' : 'on this day'}.</ThemedText>
              </Card>
            ) : (
              [...list].reverse().map((m) => <MealCard key={m.id} meal={m} />)
            )}
          </View>
        )}

        {!firstVisit && !track.more && !track.water && !track.exercise && (
          <Pressable accessibilityRole="button" onPress={() => router.navigate('/settings')} hitSlop={8} style={{ alignSelf: 'center' }}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              Also track water, exercise or fibre
            </ThemedText>
          </Pressable>
        )}
        <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
          Estimates, not medical advice.
        </ThemedText>
      </Screen>

      {!docked && (
        <View style={[styles.fabArea, { bottom: insets.bottom + BottomTabInset + Spacing.three, pointerEvents: 'box-none' }]}>
          <LogButton size={64} />
        </View>
      )}
    </View>
  );
}

function MealCard({ meal: m }: { meal: MealSummary }) {
  const theme = useTheme();
  const macros = [
    { grams: m.protein, color: theme.protein, label: 'P' },
    { grams: m.carbs, color: theme.carbs, label: 'C' },
    { grams: m.fat, color: theme.fat, label: 'F' },
  ];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${m.name}, ${Math.round(m.kcal)} calories. Open to edit.`}
      onPress={() => router.push({ pathname: '/meal/[id]', params: { id: String(m.id) } })}
      style={({ pressed }) => pressed && { opacity: 0.7 }}>
      <Card style={styles.meal}>
        {m.photoUri ? <Image source={{ uri: m.photoUri }} style={styles.thumb} contentFit="cover" /> : null}
        <View style={styles.mealText}>
          <View style={styles.mealTop}>
            <ThemedText numberOfLines={1} style={{ flex: 1, fontWeight: 600 }}>
              {m.name}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {new Date(m.eatenAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
            </ThemedText>
          </View>
          <ThemedText style={{ fontSize: 18, fontWeight: 700 }}>{Math.round(m.kcal)} kcal</ThemedText>
          <View style={{ flexDirection: 'row', gap: Spacing.three }}>
            {macros.map((x) => (
              <View key={x.label} style={styles.macro}>
                <View style={[styles.dot, { backgroundColor: x.color }]} />
                <ThemedText type="small" themeColor="textSecondary">
                  {x.label} {Math.round(x.grams)} g
                </ThemedText>
              </View>
            ))}
          </View>
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 40 },
  title: { fontSize: 30, lineHeight: 38, fontWeight: 800, letterSpacing: -0.5 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  goal: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  section: { fontSize: 20, fontWeight: 700, marginTop: Spacing.two },
  meal: { flexDirection: 'row', padding: 0, gap: 0, overflow: 'hidden', minHeight: 92 },
  thumb: { width: 96, alignSelf: 'stretch' },
  mealText: { flex: 1, padding: Spacing.two + 4, gap: 2, justifyContent: 'center' },
  mealTop: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two },
  macro: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  fabArea: { position: 'absolute', left: 0, right: 0, marginHorizontal: 'auto', maxWidth: MaxContentWidth, width: '100%', alignSelf: 'center', alignItems: 'flex-end', paddingRight: Spacing.three },
});
