/** Personal daily target: five short questions, then a plan the person can adjust. Optional; logging works without it. */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Choice, Field, Notice, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useProfile } from '@/hooks/use-profile';
import { useTheme } from '@/hooks/use-theme';
import { Alert } from '@/lib/alert';
import { dayKey, getWeights, logWeight, saveProfile } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import {
  ACTIVITY_LABELS,
  calculateTargets,
  cmToFtIn,
  defaultUnits,
  ftInToCm,
  GOAL_LABELS,
  kgToLb,
  lbToKg,
  MIN_KCAL,
  noDeficitReason,
  splitCalories,
  validateProfile,
  type Activity,
  type Goal,
  type Profile,
  type Sex,
} from '@/lib/goals';

const num = (s: string) => {
  const n = parseFloat(s.replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};
const str = (n: number | undefined, digits = 0) => (n ? String(Number(n.toFixed(digits))) : '');

const SEX_LABELS: Record<Sex, string> = { female: 'Female', male: 'Male', other: 'Prefer not to say' };
const PLAN = 4;
const TITLES = ['What’s your goal?', 'About you', 'Your height and weight', 'How active are you?', 'Your daily target'];

export default function GoalsScreen() {
  const db = useDb();
  const theme = useTheme();
  const { profile, refresh } = useProfile();

  // Someone changing an existing plan starts at the plan and opens only the answer they want to change.
  const [step, setStep] = useState(profile ? PLAN : 0);
  const [fromPlan, setFromPlan] = useState(profile != null);

  const [units, setUnits] = useState<'metric' | 'imperial'>(profile?.units ?? defaultUnits());
  const [sex, setSex] = useState<Sex | undefined>(profile?.sex);
  const [age, setAge] = useState(str(profile?.age));
  const initialFtIn = profile ? cmToFtIn(profile.heightCm) : null;
  const [heightCm, setHeightCm] = useState(str(profile?.heightCm));
  const [heightFt, setHeightFt] = useState(initialFtIn ? String(initialFtIn.ft) : '');
  const [heightIn, setHeightIn] = useState(initialFtIn ? String(initialFtIn.inches) : '');
  const [weight, setWeight] = useState(profile ? str(profile.units === 'imperial' ? kgToLb(profile.weightKg) : profile.weightKg, 1) : '');
  const [activity, setActivity] = useState<Activity | undefined>(profile?.activity);
  const [goal, setGoal] = useState<Goal | undefined>(profile?.goal);
  /** Calories the person chose themselves; null follows the formula. */
  const [ownKcal, setOwnKcal] = useState<number | null>(profile && profile.targets.kcal !== calculateTargets(profile).kcal ? profile.targets.kcal : null);
  const [saving, setSaving] = useState(false);

  const switchUnits = (next: 'metric' | 'imperial') => {
    if (next === units) return;
    // Convert what's already typed so nothing is lost.
    if (next === 'metric') {
      const cm = ftInToCm(num(heightFt), num(heightIn));
      setHeightCm(cm ? String(Math.round(cm)) : '');
      setWeight(num(weight) ? String(Math.round(lbToKg(num(weight)) * 10) / 10) : '');
    } else {
      const { ft, inches } = cmToFtIn(num(heightCm));
      setHeightFt(num(heightCm) ? String(ft) : '');
      setHeightIn(num(heightCm) ? String(inches) : '');
      setWeight(num(weight) ? String(Math.round(kgToLb(num(weight)))) : '');
    }
    setUnits(next);
  };

  /** A changed answer makes a hand-picked number stale. */
  const answer = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setOwnKcal(null);
  };

  const draft: Partial<Profile> = {
    sex,
    age: Math.round(num(age)),
    heightCm: units === 'metric' ? num(heightCm) : ftInToCm(num(heightFt), num(heightIn)),
    weightKg: units === 'metric' ? num(weight) : lbToKg(num(weight)),
    activity,
    goal,
  };
  // Check each step by filling the later ones in with valid answers.
  const FILLER: Profile = { sex: 'other', age: 30, heightCm: 170, weightKg: 70, activity: 'light', goal: 'maintain' };
  const errorAt = [
    validateProfile({ ...FILLER, goal }),
    validateProfile({ ...FILLER, sex, age: draft.age }),
    validateProfile({ ...FILLER, heightCm: draft.heightCm, weightKg: draft.weightKg }),
    validateProfile({ ...FILLER, activity }),
    validateProfile(draft),
  ];
  const complete = !errorAt[PLAN];
  const full = draft as Profile;
  const targets = complete ? (ownKcal ? splitCalories(ownKcal, full) : calculateTargets(full)) : null;

  const next = () => {
    if (errorAt[step]) return Alert.alert('Almost there', errorAt[step]);
    setStep(fromPlan ? PLAN : step + 1);
  };
  const back = () => {
    if (step === PLAN && fromPlan) return leave();
    if (fromPlan) return setStep(PLAN);
    if (step === 0) return leave();
    setStep(step - 1);
  };
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const save = async () => {
    if (!targets) return;
    setSaving(true);
    try {
      await saveProfile(db, { ...full, units, targets });
      // The weight just entered is also the first point on the weight chart.
      if (!profile && !(await getWeights(db)).some((w) => w.day === dayKey())) await logWeight(db, Math.round(full.weightKg * 100) / 100);
      await refresh();
      leave();
    } catch (e: any) {
      Alert.alert('Couldn’t save', String(e?.message ?? e));
    } finally {
      setSaving(false);
    }
  };

  const nudge = (by: number) => targets && setOwnKcal(Math.max(MIN_KCAL[full.sex], Math.min(6000, Math.round((targets.kcal + by) / 10) * 10)));
  const caution = complete ? noDeficitReason(full) : null;
  const answers = complete
    ? [
        { step: 0, label: 'Goal', value: GOAL_LABELS[full.goal] },
        { step: 1, label: 'About you', value: `${SEX_LABELS[full.sex]}, ${full.age}` },
        {
          step: 2,
          label: 'Height and weight',
          value: units === 'metric' ? `${Math.round(full.heightCm)} cm, ${str(num(weight), 1)} kg` : `${num(heightFt)} ft ${num(heightIn)} in, ${str(num(weight), 1)} lb`,
        },
        { step: 3, label: 'Activity', value: ACTIVITY_LABELS[full.activity] },
      ]
    : [];

  return (
    <Screen edges={['bottom']} contentStyle={{ paddingTop: Spacing.two, gap: Spacing.four - 4 }}>
      {!fromPlan && (
        <View style={{ flexDirection: 'row', gap: 6 }} accessible accessibilityLabel={`Step ${step + 1} of ${PLAN + 1}`}>
          {TITLES.map((t, i) => (
            <View key={t} style={[styles.bar, { backgroundColor: i <= step ? theme.text : theme.backgroundSelected }]} />
          ))}
        </View>
      )}
      <View style={{ gap: Spacing.one }}>
        <ThemedText accessibilityRole="header" style={styles.title}>
          {TITLES[step]}
        </ThemedText>
        {step < PLAN && (
          <ThemedText themeColor="textSecondary">
            {step === 0 ? 'Your answers stay on this device.' : step === 1 ? 'Both change how much energy a body uses at rest.' : step === 2 ? 'A close guess is fine.' : 'Count exercise only, not walking around the house.'}
          </ThemedText>
        )}
      </View>

      {step === 0 && (
        <Choice
          vertical
          value={goal}
          onChange={(g) => {
            answer(setGoal)(g);
            setStep(fromPlan ? PLAN : 1);
          }}
          options={(Object.keys(GOAL_LABELS) as Goal[]).map((g) => ({ value: g, label: GOAL_LABELS[g] }))}
        />
      )}

      {step === 1 && (
        <>
          <Choice vertical value={sex} onChange={answer(setSex)} options={(Object.keys(SEX_LABELS) as Sex[]).map((s) => ({ value: s, label: SEX_LABELS[s] }))} />
          <Field label="Age" value={age} onChangeText={answer(setAge)} keyboardType="number-pad" placeholder="30" maxLength={3} returnKeyType="next" onSubmitEditing={next} />
        </>
      )}

      {step === 2 && (
        <>
          <Choice
            value={units}
            onChange={switchUnits}
            options={[
              { value: 'imperial', label: 'lb / ft' },
              { value: 'metric', label: 'kg / cm' },
            ]}
          />
          {units === 'metric' ? (
            <Field label="Height (cm)" value={heightCm} onChangeText={answer(setHeightCm)} keyboardType="number-pad" placeholder="170" maxLength={3} />
          ) : (
            <View style={{ flexDirection: 'row', gap: Spacing.two }}>
              <Field label="Height (ft)" value={heightFt} onChangeText={answer(setHeightFt)} keyboardType="number-pad" placeholder="5" maxLength={1} />
              <Field label="and inches" value={heightIn} onChangeText={answer(setHeightIn)} keyboardType="number-pad" placeholder="8" maxLength={2} />
            </View>
          )}
          <Field
            label={`Weight (${units === 'metric' ? 'kg' : 'lb'})`}
            value={weight}
            onChangeText={answer(setWeight)}
            keyboardType="decimal-pad"
            placeholder={units === 'metric' ? '70' : '155'}
            maxLength={5}
            returnKeyType="next"
            onSubmitEditing={next}
          />
        </>
      )}

      {step === 3 && (
        <Choice
          vertical
          value={activity}
          onChange={(a) => {
            answer(setActivity)(a);
            setStep(PLAN);
          }}
          options={(Object.keys(ACTIVITY_LABELS) as Activity[]).map((a) => ({ value: a, label: ACTIVITY_LABELS[a] }))}
        />
      )}

      {step === PLAN && targets && (
        <>
          <Card style={{ alignItems: 'center', padding: Spacing.four - 4 }}>
            <View style={styles.adjust}>
              <Round icon="minus" label="50 calories less" onPress={() => nudge(-50)} />
              <View style={{ alignItems: 'center', minWidth: 130 }}>
                <ThemedText style={styles.kcal}>{targets.kcal}</ThemedText>
                <ThemedText themeColor="textSecondary">calories a day</ThemedText>
              </View>
              <Round icon="plus" label="50 calories more" onPress={() => nudge(50)} />
            </View>
            <View style={styles.macros}>
              {(
                [
                  ['Protein', targets.protein, theme.protein],
                  ['Carbs', targets.carbs, theme.carbs],
                  ['Fat', targets.fat, theme.fat],
                ] as const
              ).map(([label, grams, color]) => (
                <View key={label} style={{ alignItems: 'center', flex: 1 }}>
                  <ThemedText style={{ fontSize: 18, fontWeight: 700 }}>{grams} g</ThemedText>
                  <View style={styles.key}>
                    <View style={[styles.dot, { backgroundColor: color }]} />
                    <ThemedText type="small" themeColor="textSecondary">
                      {label}
                    </ThemedText>
                  </View>
                </View>
              ))}
            </View>
            {ownKcal != null && (
              <Pressable accessibilityRole="button" onPress={() => setOwnKcal(null)} hitSlop={10}>
                <ThemedText type="linkPrimary">Back to the suggested {calculateTargets(full).kcal}</ThemedText>
              </Pressable>
            )}
          </Card>
          {caution && <Notice tone="warning">{caution}</Notice>}
          {fromPlan && (
            <Card style={{ paddingVertical: Spacing.one, gap: 0 }}>
              {answers.map((a, i) => (
                <Pressable
                  key={a.label}
                  accessibilityRole="button"
                  onPress={() => setStep(a.step)}
                  style={({ pressed }) => [styles.answer, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }, pressed && { opacity: 0.6 }]}>
                  <View style={{ flex: 1 }}>
                    <ThemedText type="small" themeColor="textSecondary">
                      {a.label}
                    </ThemedText>
                    <ThemedText style={{ fontWeight: 600 }}>{a.value}</ThemedText>
                  </View>
                  <Icon name="right" color={theme.textSecondary} size={18} />
                </Pressable>
              ))}
            </Card>
          )}
          <ThemedText type="small" themeColor="textSecondary">
            An estimate from the Mifflin-St Jeor equation, not medical advice. If you’re pregnant, have a medical condition or a history
            of disordered eating, talk to a doctor or dietitian first.
          </ThemedText>
        </>
      )}

      <View style={{ flexDirection: 'row', gap: Spacing.two }}>
        <Button title={step === 0 && !fromPlan ? 'Not now' : step === PLAN && fromPlan ? 'Cancel' : 'Back'} variant="secondary" onPress={back} style={{ flex: 1 }} />
        {step === PLAN ? (
          <Button title={profile ? 'Save' : 'Use this target'} onPress={save} loading={saving} disabled={!targets} style={{ flex: 2 }} />
        ) : (
          <Button title={fromPlan ? 'Done' : 'Next'} onPress={next} disabled={!!errorAt[step]} style={{ flex: 2 }} />
        )}
      </View>
      {step === PLAN && !fromPlan && (
        <Button title="Change an answer" variant="ghost" onPress={() => setFromPlan(true)} style={{ marginTop: -Spacing.two }} />
      )}
    </Screen>
  );
}

function Round({ icon, label, onPress }: { icon: 'plus' | 'minus'; label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.round, { backgroundColor: theme.backgroundSelected, opacity: pressed ? 0.6 : 1 }]}>
      <Icon name={icon} color={theme.text} size={20} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flex: 1, height: 4, borderRadius: 2 },
  title: { fontSize: 28, lineHeight: 36, fontWeight: 800, letterSpacing: -0.5 },
  adjust: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  kcal: { fontSize: 48, lineHeight: 56, fontWeight: 800, letterSpacing: -1, fontVariant: ['tabular-nums'] },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  macros: { flexDirection: 'row', alignSelf: 'stretch', marginTop: Spacing.two },
  key: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  answer: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 60, paddingVertical: Spacing.two },
});
