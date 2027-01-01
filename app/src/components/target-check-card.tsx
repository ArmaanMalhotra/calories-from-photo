/** Progress: does the target fit, going by what was eaten and how weight moved? See lib/target-check.ts. */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, SectionTitle } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useProfile } from '@/hooks/use-profile';
import { Alert } from '@/lib/alert';
import { addDays, dayKey, getDailyTotals, getExtras, saveProfile, type WeightEntry } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import { kgToLb, type Targets } from '@/lib/goals';
import { checkTarget, type TargetCheck } from '@/lib/target-check';

const plain = (n: number) => Math.round(n).toLocaleString();

export function TargetCheckCard({ weights }: { weights: WeightEntry[] }) {
  const db = useDb();
  const { profile, refresh } = useProfile();
  const [check, setCheck] = useState<TargetCheck | null>(null);
  const [kept, setKept] = useState(false);

  const load = useCallback(async () => {
    const today = dayKey();
    const from = addDays(today, -28);
    const [days, extras] = await Promise.all([getDailyTotals(db, from, today), getExtras(db)]);
    const exercise = extras.exercise.filter((x) => x.day >= from && x.day < today).reduce((a, x) => a + x.kcal, 0);
    setCheck(checkTarget({ profile, days, weights, today, exercisePerDay: extras.track.exercise && extras.track.eatBack ? exercise / 28 : 0 }));
  }, [db, profile, weights]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  if (!profile || !check) return null;
  // Nothing to say to someone who isn't weighing themselves.
  if (check.state === 'waiting' && check.weighIns < 2) return null;

  const use = async (targets: Targets) => {
    try {
      await saveProfile(db, { ...profile, targets });
      await refresh();
    } catch (e) {
      Alert.alert('Couldn’t save', String(e));
    }
  };

  const old = profile.targets.kcal;
  const imperial = profile.units === 'imperial';
  const weekly = check.state === 'ready' ? Math.abs(imperial ? kgToLb(check.kgPerWeek) : check.kgPerWeek) : 0;
  const moving =
    check.state !== 'ready' ? '' : weekly < 0.1 ? 'your weight held steady' : `your weight went ${check.kgPerWeek < 0 ? 'down' : 'up'} by about ${weekly.toFixed(1)} ${imperial ? 'lb' : 'kg'} a week`;

  return (
    <>
      <SectionTitle>Does your target fit?</SectionTitle>
      <Card style={{ gap: Spacing.two }}>
        {check.state === 'waiting' ? (
          <ThemedText type="small">
            After about three weeks of logging most days and weighing in weekly, this compares your target with your own results. So far:{' '}
            {check.loggedDays} full {check.loggedDays === 1 ? 'day' : 'days'} and {check.weighIns} weigh-ins in the last four weeks.
          </ThemedText>
        ) : check.state === 'unclear' ? (
          <ThemedText type="small">
            Your food log and your weight don’t tell a clear story yet. Forgotten snacks, a change of scales or a week of water weight can all do that. It looks
            again each time you weigh in.
          </ThemedText>
        ) : (
          <>
            <ThemedText style={{ fontWeight: 600 }}>
              You use about {plain(check.uses)} kcal a day, give or take {plain(check.giveOrTake)}
            </ThemedText>
            <ThemedText type="small">
              Over the last four weeks you logged about {plain(check.eaten)} a day and {moving}.{' '}
              {check.suggested ? `For your goal, that points to about ${plain(check.suggested.kcal)} a day instead of ${plain(old)}.` : `Your target of ${plain(old)} fits.`}
            </ThemedText>
            {check.suggested && !kept ? (
              <View style={{ flexDirection: 'row', gap: Spacing.two }}>
                <Button title={`Use ${plain(check.suggested.kcal)}`} onPress={() => use(check.suggested!)} style={{ flex: 1 }} />
                <Button title={`Keep ${plain(old)}`} variant="secondary" onPress={() => setKept(true)} style={{ flex: 1 }} />
              </View>
            ) : null}
            <ThemedText type="small" themeColor="textSecondary">
              An estimate, not medical advice. It isn’t meant for pregnancy, breastfeeding, illness or anyone who has had an eating disorder.
            </ThemedText>
          </>
        )}
      </Card>
    </>
  );
}
