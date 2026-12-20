import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Choice, Field, Notice, Screen, SectionTitle } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useProfile } from '@/hooks/use-profile';
import { useTheme } from '@/hooks/use-theme';
import { Alert } from '@/lib/alert';
import { saveProfile } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import {
  ACTIVITY_LABELS,
  calculateTargets,
  cmToFtIn,
  ftInToCm,
  GOAL_LABELS,
  kgToLb,
  lbToKg,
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

export default function OnboardingScreen() {
  const db = useDb();
  const theme = useTheme();
  const { profile, refresh } = useProfile();
  const editing = profile != null;

  const [units, setUnits] = useState<'metric' | 'imperial'>(profile?.units ?? 'imperial');
  const [sex, setSex] = useState<Sex | undefined>(profile?.sex);
  const [age, setAge] = useState(str(profile?.age));
  const initialFtIn = profile ? cmToFtIn(profile.heightCm) : null;
  const [heightCm, setHeightCm] = useState(str(profile?.heightCm));
  const [heightFt, setHeightFt] = useState(initialFtIn ? String(initialFtIn.ft) : '');
  const [heightIn, setHeightIn] = useState(initialFtIn ? String(initialFtIn.inches) : '');
  const [weight, setWeight] = useState(
    profile ? str(profile.units === 'imperial' ? kgToLb(profile.weightKg) : profile.weightKg, 1) : ''
  );
  const [activity, setActivity] = useState<Activity | undefined>(profile?.activity);
  const [goal, setGoal] = useState<Goal | undefined>(profile?.goal);
  const [saving, setSaving] = useState(false);

  const switchUnits = (next: 'metric' | 'imperial') => {
    if (next === units) return;
    // Convert what's already typed so the user doesn't lose it.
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

  const draft: Partial<Profile> = {
    sex,
    age: Math.round(num(age)),
    heightCm: units === 'metric' ? num(heightCm) : ftInToCm(num(heightFt), num(heightIn)),
    weightKg: units === 'metric' ? num(weight) : lbToKg(num(weight)),
    activity,
    goal,
  };
  const error = validateProfile(draft);
  const targets = error ? null : calculateTargets(draft as Profile);

  const onSave = async () => {
    if (error || !targets) {
      Alert.alert('Almost there', error ?? 'Please fill in every field.');
      return;
    }
    setSaving(true);
    try {
      await saveProfile(db, { ...(draft as Profile), units, targets });
      await refresh();
      if (editing) router.back();
      else router.replace('/');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen edges={editing ? ['bottom'] : ['top', 'bottom']}>
      {!editing && (
        <View style={{ gap: Spacing.two, marginTop: Spacing.four }}>
          <ThemedText type="subtitle">Snap a photo. Know what you ate.</ThemedText>
          <ThemedText themeColor="textSecondary">
            A few quick questions to set your daily calorie and protein targets. Everything stays on your phone.
          </ThemedText>
        </View>
      )}

      <SectionTitle>Units</SectionTitle>
      <Choice
        value={units}
        onChange={switchUnits}
        options={[
          { value: 'imperial', label: 'lb / ft' },
          { value: 'metric', label: 'kg / cm' },
        ]}
      />

      <SectionTitle>About you</SectionTitle>
      <ThemedText type="small" themeColor="textSecondary">
        Sex (used only for the calorie formula)
      </ThemedText>
      <Choice
        value={sex}
        onChange={setSex}
        options={[
          { value: 'female', label: 'Female' },
          { value: 'male', label: 'Male' },
          { value: 'other', label: 'Prefer not to say' },
        ]}
      />
      <View style={{ flexDirection: 'row', gap: Spacing.two }}>
        <Field label="Age" value={age} onChangeText={setAge} keyboardType="number-pad" placeholder="30" maxLength={3} />
        <Field
          label={`Weight (${units === 'metric' ? 'kg' : 'lb'})`}
          value={weight}
          onChangeText={setWeight}
          keyboardType="decimal-pad"
          placeholder={units === 'metric' ? '70' : '155'}
          maxLength={5}
        />
      </View>
      {units === 'metric' ? (
        <Field label="Height (cm)" value={heightCm} onChangeText={setHeightCm} keyboardType="number-pad" placeholder="170" maxLength={3} />
      ) : (
        <View style={{ flexDirection: 'row', gap: Spacing.two }}>
          <Field label="Height (ft)" value={heightFt} onChangeText={setHeightFt} keyboardType="number-pad" placeholder="5" maxLength={1} />
          <Field label="(in)" value={heightIn} onChangeText={setHeightIn} keyboardType="number-pad" placeholder="8" maxLength={2} />
        </View>
      )}

      <SectionTitle>Activity</SectionTitle>
      <Choice
        vertical
        value={activity}
        onChange={setActivity}
        options={(Object.keys(ACTIVITY_LABELS) as Activity[]).map((a) => ({ value: a, label: ACTIVITY_LABELS[a] }))}
      />

      <SectionTitle>Goal</SectionTitle>
      <Choice
        value={goal}
        onChange={setGoal}
        options={(Object.keys(GOAL_LABELS) as Goal[]).map((g) => ({ value: g, label: GOAL_LABELS[g] }))}
      />

      {targets && (
        <Card>
          <ThemedText type="smallBold" themeColor="textSecondary">
            YOUR DAILY PLAN
          </ThemedText>
          <ThemedText style={{ fontSize: 36, lineHeight: 42, fontWeight: 700 }}>{targets.kcal} kcal</ThemedText>
          <View style={{ flexDirection: 'row', gap: Spacing.three }}>
            <ThemedText style={{ color: theme.protein, fontWeight: 600 }}>{targets.protein} g protein</ThemedText>
            <ThemedText style={{ color: theme.carbs, fontWeight: 600 }}>{targets.carbs} g carbs</ThemedText>
            <ThemedText style={{ color: theme.fat, fontWeight: 600 }}>{targets.fat} g fat</ThemedText>
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            Estimated with the Mifflin-St Jeor equation. You can change this any time in Settings.
          </ThemedText>
        </Card>
      )}

      <Notice>
        This app gives estimates, not medical advice. If you have a medical condition, are pregnant, or have a history of
        disordered eating, talk to a doctor or registered dietitian before changing how you eat.
      </Notice>

      <Button title={editing ? 'Save' : 'Start tracking'} onPress={onSave} loading={saving} disabled={!!error} />
    </Screen>
  );
}
