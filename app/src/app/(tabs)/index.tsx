import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CalorieRing, MacroBar } from '@/components/progress';
import { ThemedText } from '@/components/themed-text';
import { LogSheet } from '@/components/log-sheet';
import { Card, Screen } from '@/components/ui';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { useProfile } from '@/hooks/use-profile';
import { useTheme } from '@/hooks/use-theme';
import { dayKey, getMealsForDay, type MealSummary } from '@/lib/db';
import { useDb } from '@/lib/db-provider';

function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function dayLabel(d: Date) {
  const today = dayKey();
  const k = dayKey(d);
  if (k === today) return 'Today';
  if (k === dayKey(addDays(new Date(), -1))) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}

export default function TodayScreen() {
  const db = useDb();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { profile } = useProfile();
  const [date, setDate] = useState(() => new Date());
  const [meals, setMeals] = useState<MealSummary[]>([]);
  const key = dayKey(date);
  const isToday = key === dayKey();
  const [logging, setLogging] = useState(false);
  const reload = useCallback(() => getMealsForDay(db, key).then(setMeals), [db, key]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getMealsForDay(db, key).then((m) => active && setMeals(m));
      return () => {
        active = false;
      };
    }, [db, key])
  );

  const totals = meals.reduce(
    (acc, m) => ({
      kcal: acc.kcal + m.kcal,
      protein: acc.protein + m.protein,
      carbs: acc.carbs + m.carbs,
      fat: acc.fat + m.fat,
      low: acc.low + m.kcalLow,
      high: acc.high + m.kcalHigh,
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0, low: 0, high: 0 }
  );
  const targets = profile?.targets ?? { kcal: 2000, protein: 120, carbs: 220, fat: 65 };

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <Screen edges={['top']} contentStyle={{ paddingBottom: BottomTabInset + 120 }}>
        <View style={styles.dayRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous day"
            hitSlop={12}
            onPress={() => setDate((d) => addDays(d, -1))}>
            <ThemedText type="subtitle">‹</ThemedText>
          </Pressable>
          <ThemedText type="subtitle" style={{ fontSize: 26 }}>
            {dayLabel(date)}
          </ThemedText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next day"
            hitSlop={12}
            disabled={isToday}
            onPress={() => setDate((d) => addDays(d, 1))}
            style={{ opacity: isToday ? 0.2 : 1 }}>
            <ThemedText type="subtitle">›</ThemedText>
          </Pressable>
        </View>

        <Card style={{ alignItems: 'center', gap: Spacing.three }}>
          <CalorieRing eaten={totals.kcal} target={targets.kcal} />
          <ThemedText type="small" themeColor="textSecondary">
            {Math.round(totals.kcal)} eaten of {targets.kcal} kcal
            {meals.length > 0 ? `  ·  likely ${Math.round(totals.low)}–${Math.round(totals.high)}` : ''}
          </ThemedText>
          <View style={{ flexDirection: 'row', gap: Spacing.three, alignSelf: 'stretch' }}>
            <MacroBar label="Protein" value={totals.protein} target={targets.protein} color={theme.protein} />
            <MacroBar label="Carbs" value={totals.carbs} target={targets.carbs} color={theme.carbs} />
            <MacroBar label="Fat" value={totals.fat} target={targets.fat} color={theme.fat} />
          </View>
        </Card>

        <ThemedText type="smallBold" themeColor="textSecondary" style={{ marginTop: Spacing.two }}>
          MEALS
        </ThemedText>
        {meals.length === 0 ? (
          <Card>
            <ThemedText themeColor="textSecondary">
              Nothing logged {isToday ? 'yet today' : 'on this day'}. Tap the button below to snap your first meal.
            </ThemedText>
          </Card>
        ) : (
          meals.map((m) => (
            <Pressable
              key={m.id}
              accessibilityRole="button"
              accessibilityLabel={`${m.name}, ${Math.round(m.kcal)} calories. Open to edit.`}
              onPress={() => router.push({ pathname: '/meal/[id]', params: { id: String(m.id) } })}>
              <Card style={styles.mealRow}>
                {m.photoUri ? (
                  <Image source={{ uri: m.photoUri }} style={styles.thumb} contentFit="cover" />
                ) : (
                  <View style={[styles.thumb, { backgroundColor: theme.backgroundSelected, alignItems: 'center', justifyContent: 'center' }]}>
                    <ThemedText>🍽️</ThemedText>
                  </View>
                )}
                <View style={{ flex: 1, gap: 2 }}>
                  <ThemedText numberOfLines={1} style={{ fontWeight: 600 }}>
                    {m.name}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {new Date(m.eatenAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} · P{' '}
                    {Math.round(m.protein)} · C {Math.round(m.carbs)} · F {Math.round(m.fat)}
                  </ThemedText>
                </View>
                <ThemedText style={{ fontWeight: 700 }}>{Math.round(m.kcal)}</ThemedText>
              </Card>
            </Pressable>
          ))
        )}

        <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center', marginTop: Spacing.two }}>
          Calories are AI estimates and can be off by 20–40%. Not medical advice.
        </ThemedText>
      </Screen>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Log a meal"
        onPress={() => setLogging(true)}
        style={({ pressed }) => [
          styles.fab,
          { backgroundColor: theme.text, bottom: insets.bottom + BottomTabInset + Spacing.three, opacity: pressed ? 0.8 : 1 },
        ]}>
        <ThemedText style={{ color: theme.background, fontWeight: 700, fontSize: 17 }}>＋  Log a meal</ThemedText>
      </Pressable>
      <LogSheet visible={logging} day={isToday ? undefined : key} onClose={() => setLogging(false)} onLogged={reload} />
    </View>
  );
}

const styles = StyleSheet.create({
  dayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: Spacing.two },
  mealRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.two },
  thumb: { width: 56, height: 56, borderRadius: 12 },
  fab: {
    position: 'absolute',
    alignSelf: 'center',
    paddingHorizontal: Spacing.four,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
});
