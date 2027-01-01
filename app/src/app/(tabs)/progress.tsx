import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { WeightChart } from '@/components/charts';
import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, Screen, SectionTitle } from '@/components/ui';
import { WeekCard } from '@/components/week-card';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { useProfile } from '@/hooks/use-profile';
import { useTheme } from '@/hooks/use-theme';
import { offerUndo } from '@/hooks/use-undo';
import {
  computeStreak,
  dayKey,
  deleteWeight,
  getLoggedDays,
  getWeights,
  logWeight,
  type WeightEntry,
} from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import { Alert } from '@/lib/alert';
import { defaultUnits, kgToLb, lbToKg } from '@/lib/goals';
import { prettyDay, weekEnding } from '@/lib/week';

export default function ProgressScreen() {
  const db = useDb();
  const theme = useTheme();
  const { profile } = useProfile();
  const imperial = (profile?.units ?? defaultUnits()) === 'imperial';
  const unit = imperial ? 'lb' : 'kg';
  const toDisplay = (kg: number) => (imperial ? kgToLb(kg) : kg);

  const [streak, setStreak] = useState(0);
  const [daysLogged, setDaysLogged] = useState(0);
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [input, setInput] = useState('');
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    const today = dayKey();
    const [logged, w] = await Promise.all([getLoggedDays(db), getWeights(db)]);
    setStreak(computeStreak(logged, today));
    const week = new Set(weekEnding(today));
    setDaysLogged(logged.filter((d) => week.has(d)).length);
    setWeights(w);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const saveWeight = async () => {
    const v = parseFloat(input.replace(',', '.'));
    const kg = imperial ? lbToKg(v) : v;
    if (!Number.isFinite(kg) || kg < 25 || kg > 350) {
      Alert.alert('Check the number', `Enter your weight in ${unit}.`);
      return;
    }
    await logWeight(db, Math.round(kg * 100) / 100);
    setInput('');
    load();
  };

  const remove = async (w: WeightEntry) => {
    await deleteWeight(db, w.day);
    load();
    offerUndo({
      text: `Deleted ${toDisplay(w.kg).toFixed(1)} ${unit}, ${prettyDay(w.day)}`,
      undo: async () => {
        await logWeight(db, w.kg, w.day);
        load();
      },
    });
  };

  const first = weights[0];
  const last = weights[weights.length - 1];
  const change = first && last && weights.length > 1 ? toDisplay(last.kg) - toDisplay(first.kg) : null;
  const loggedToday = last?.day === dayKey();
  const recentFirst = [...weights].reverse();

  return (
    <Screen edges={['top']} contentStyle={{ paddingBottom: BottomTabInset + 40 }}>
      <ThemedText accessibilityRole="header" style={styles.title}>
        Progress
      </ThemedText>

      <View style={styles.tiles}>
        <Card style={styles.tile}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <ThemedText style={styles.big}>{streak}</ThemedText>
            {streak > 0 && <Icon name="flame" color={theme.streak} size={24} />}
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            day streak
          </ThemedText>
        </Card>
        <Card style={styles.tile}>
          <ThemedText style={styles.big}>{daysLogged}/7</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            days logged this week
          </ThemedText>
        </Card>
      </View>

      <SectionTitle>Calories</SectionTitle>
      <WeekCard />

      <SectionTitle>Weight</SectionTitle>
      <Card>
        {weights.length > 0 ? (
          <>
            <View style={styles.tiles}>
              <View style={{ flex: 1 }}>
                <ThemedText style={styles.big}>
                  {toDisplay(last.kg).toFixed(1)} <ThemedText themeColor="textSecondary">{unit}</ThemedText>
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  latest
                </ThemedText>
              </View>
              {change != null && (
                <View style={{ flex: 1 }}>
                  <ThemedText style={styles.big}>
                    {change > 0 ? '+' : change < 0 ? '−' : ''}
                    {Math.abs(change).toFixed(1)}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {unit} since {prettyDay(first.day, false)}
                  </ThemedText>
                </View>
              )}
            </View>
            {weights.length > 1 ? (
              <WeightChart points={weights} unit={unit} toDisplay={toDisplay} />
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                Log your weight on another day to see a trend line.
              </ThemedText>
            )}
          </>
        ) : (
          <ThemedText themeColor="textSecondary">
            Weigh yourself at the same time of day (e.g. mornings) for the clearest trend. Daily ups and downs of 1–2{' '}
            {unit} are normal water weight.
          </ThemedText>
        )}
        <View style={styles.inputRow}>
          <Field
            value={input}
            onChangeText={setInput}
            placeholder={loggedToday ? `Update today (${unit})` : `Today’s weight (${unit})`}
            keyboardType="decimal-pad"
            maxLength={6}
            returnKeyType="done"
            onSubmitEditing={saveWeight}
          />
          <Button title={loggedToday ? 'Update' : 'Log'} onPress={saveWeight} disabled={!input.trim()} />
        </View>
      </Card>

      {weights.length > 0 && (
        <Card style={{ paddingVertical: Spacing.one }}>
          {(showAll ? recentFirst : recentFirst.slice(0, 5)).map((w, i) => (
            <View
              key={w.day}
              style={[
                styles.row,
                i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
              ]}>
              <ThemedText>{prettyDay(w.day)}</ThemedText>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
                <ThemedText>
                  {toDisplay(w.kg).toFixed(1)} {unit}
                </ThemedText>
                <Pressable accessibilityRole="button" accessibilityLabel={`Delete the weigh-in of ${prettyDay(w.day)}`} onPress={() => remove(w)} hitSlop={12}>
                  <Icon name="close" color={theme.textSecondary} size={18} />
                </Pressable>
              </View>
            </View>
          ))}
          {weights.length > 5 && (
            <Pressable onPress={() => setShowAll((s) => !s)} style={styles.row} accessibilityRole="button">
              <ThemedText type="linkPrimary">{showAll ? 'Show less' : `Show all ${weights.length}`}</ThemedText>
            </Pressable>
          )}
        </Card>
      )}
      {weights.length > 0 && (
        <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
          If your weight changes a lot, update your goals in Settings.
        </ThemedText>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 30, lineHeight: 38, fontWeight: 800, letterSpacing: -0.5 },
  tiles: { flexDirection: 'row', gap: Spacing.three },
  tile: { flex: 1 },
  big: { fontSize: 28, lineHeight: 34, fontWeight: 700 },
  inputRow: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: Spacing.two + 2 },
});
