/** Add exercise to a day: pick an activity, how hard and how long. */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Choice, Field, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useProfile } from '@/hooks/use-profile';
import { ACTIVITIES, kcalUsed } from '@/lib/activity';
import { dayKey, getWeights, updateExtras } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import { defaultUnits, kgToLb, lbToKg } from '@/lib/goals';
import { newId } from '@/lib/my-foods';

const number = (t: string) => {
  const n = parseFloat(t.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export default function ExerciseScreen() {
  const db = useDb();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const { profile } = useProfile();
  const units = profile?.units ?? defaultUnits();
  const [id, setId] = useState('walk');
  const [level, setLevel] = useState('1');
  const [minutes, setMinutes] = useState('30');
  const [own, setOwn] = useState({ name: '', kcal: '' });
  /** From the latest weigh-in or the target's questions; asked for only when neither exists. */
  const [known, setKnown] = useState<number | null | undefined>(undefined);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getWeights(db).then((w) => setKnown(w.at(-1)?.kg ?? null));
  }, [db]);
  if (known === undefined) return null;

  const weight = known ?? profile?.weightKg ?? null;
  const kg = weight ?? (units === 'imperial' ? lbToKg(number(typed)) : number(typed));
  const activity = ACTIVITIES.find((a) => a.id === id);
  const l = activity?.levels[Math.min(Number(level), activity.levels.length - 1)];
  const mins = Math.min(number(minutes), 1440);
  const kcal = l ? (kg >= 20 && kg <= 400 ? kcalUsed(l.met, mins, kg) : 0) : Math.min(Math.round(number(own.kcal)), 5000);
  const name = activity ? (activity.levels.length > 1 ? `${activity.name}, ${l!.label.toLowerCase()}` : activity.name) : own.name.trim() || 'Exercise';

  const save = async () => {
    setBusy(true);
    await updateExtras(db, (e) => ({ ...e, exercise: [...e.exercise, { id: newId(), day: day ?? dayKey(), name, minutes: Math.round(mins), kcal }] }));
    router.back();
  };

  return (
    <Screen edges={['bottom']}>
      <Choice value={id} onChange={setId} options={[...ACTIVITIES.map((a) => ({ value: a.id, label: a.name })), { value: 'own', label: 'Something else' }]} />
      {activity && activity.levels.length > 1 && (
        <>
          <ThemedText type="smallBold">How hard?</ThemedText>
          <Choice value={String(Math.min(Number(level), activity.levels.length - 1))} onChange={setLevel} options={activity.levels.map((x, i) => ({ value: String(i), label: x.label }))} />
        </>
      )}
      {!activity && <Field label="What was it?" value={own.name} onChangeText={(t) => setOwn({ ...own, name: t })} placeholder="e.g. Climbing" maxLength={60} style={{ flex: 0 }} />}
      <View style={{ flexDirection: 'row', gap: Spacing.two }}>
        <Field label="Minutes" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" maxLength={4} />
        {!activity && <Field label="Calories used" value={own.kcal} onChangeText={(t) => setOwn({ ...own, kcal: t })} keyboardType="number-pad" placeholder="From your watch" maxLength={4} />}
        {activity && !weight && <Field label={`Your weight (${units === 'imperial' ? 'lb' : 'kg'})`} value={typed} onChangeText={setTyped} keyboardType="decimal-pad" placeholder={units === 'imperial' ? '155' : '70'} maxLength={5} />}
      </View>
      {activity && (
        <Card>
          <ThemedText style={{ fontWeight: 700, fontSize: 20 }}>{kcal ? `About ${kcal} kcal` : 'Add your weight for an estimate'}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Beyond what you’d use at rest{weight ? `, at ${Math.round(units === 'imperial' ? kgToLb(weight) : weight)} ${units === 'imperial' ? 'lb' : 'kg'}` : ''}. An average from the Compendium of Physical Activities; people vary a lot.
          </ThemedText>
        </Card>
      )}
      <Button title="Add" onPress={save} disabled={!kcal || !mins} loading={busy} />
    </Screen>
  );
}
