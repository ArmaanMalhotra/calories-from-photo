/** A food from a pack or a menu: type the numbers in, or check the ones read from a photo of the label. */
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Button, Choice, Field, Notice, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useMyFoods } from '@/hooks/use-my-foods';
import { useTheme } from '@/hooks/use-theme';
import { Alert } from '@/lib/alert';
import { setDraft } from '@/lib/draft';
import { addsUp, LABEL_FIELDS, type PrintedLabel } from '@/lib/label-text';
import { makeFood, newId, toForm, type MyFood } from '@/lib/my-foods';
import type { MoreNutrients } from '@/lib/nutrition';

/** Save buttons: a new food is usually wanted right away. */
export function Finish({ old, make, disabled, doubt }: { old?: MyFood; make: () => MyFood; disabled: boolean; /** Asked before saving, when the numbers can hardly be right. */ doubt?: string }) {
  const { keep, forget } = useMyFoods();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const [busy, setBusy] = useState(false);
  const save = (log: boolean) => () =>
    doubt
      ? Alert.alert('Is that right?', doubt, [
          { text: 'Change it', style: 'cancel' },
          { text: 'Yes, save', onPress: () => void go(log) },
        ])
      : void go(log);
  const go = async (log: boolean) => {
    setBusy(true);
    const f = make();
    await keep(f);
    setBusy(false);
    if (!log) return router.back();
    setDraft({ items: f.items });
    router.replace({ pathname: '/scan', params: day ? { day } : {} });
  };
  const remove = () =>
    Alert.alert('Delete from My foods?', 'Meals you’ve already logged stay as they are.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await forget(old!.id);
          router.back();
        },
      },
    ]);
  if (old)
    return (
      <>
        <Button title="Save" onPress={save(false)} disabled={disabled} loading={busy} />
        <Button title="Delete" variant="ghost" onPress={remove} />
      </>
    );
  return (
    <>
      <Button title="Save and log it" onPress={save(true)} disabled={disabled} loading={busy} />
      <Button title="Just save" variant="secondary" onPress={save(false)} disabled={disabled || busy} />
    </>
  );
}

const parse = (t: string): number | null => {
  const n = parseFloat(t.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const show = (n: number | null | undefined) => (n == null ? '' : String(n));

const WORD: Record<(typeof LABEL_FIELDS)[number], string> = { kcal: 'calories', carbs: 'carbs', protein: 'protein', fat: 'fat' };

interface Props {
  old?: MyFood;
  suggestedName?: string;
  /** Numbers read from a photo, for the person to check. */
  label?: PrintedLabel;
  /** Shown above the form, such as the photo. */
  top?: ReactNode;
  /** Shown below the button. */
  bottom?: ReactNode;
  /** Instead of the usual save buttons, for a label. The name can be empty. */
  onChecked?: (food: MyFood) => void;
}

export function FoodForm({ old, suggestedName, label, top, bottom, onChecked }: Props) {
  const theme = useTheme();
  const from = old ? toForm(old) : label && { name: '', ...label.values, grams: label.servingSize ?? (label.per === '100' ? 100 : null), more: undefined };
  const [name, setName] = useState(from?.name || suggestedName || '');
  const [basis, setBasis] = useState<'serving' | '100'>(label?.per ?? 'serving');
  const unit = label?.unit ?? 'g';
  const [v, setV] = useState({
    kcal: show(from?.kcal), protein: show(from?.protein), carbs: show(from?.carbs), fat: show(from?.fat), grams: show(from?.grams),
    fiber: show(from?.more?.fiber), sugar: show(from?.more?.sugar), sodiumMg: show(from?.more?.sodiumMg),
  });
  const [more, setMore] = useState(!!from?.more);
  const set = (k: keyof typeof v) => (t: string) => setV((x) => ({ ...x, [k]: t }));

  const grams = parse(v.grams) || null;
  // Everything is kept per serving, whichever way the pack prints it.
  const scale = basis === '100' ? (grams ?? 0) / 100 : 1;
  const n = (k: keyof typeof v) => (parse(v[k]) ?? 0) * scale;
  const kcal = n('kcal');
  const fromMacros = n('protein') * 4 + n('carbs') * 4 + n('fat') * 9;
  const problem =
    kcal > 4000 ? 'That’s more than 4000 kcal in one serving. Check the numbers.'
    : grams && kcal / grams > 9.3 ? 'That’s more calories than pure fat of that weight. Check the serving weight.'
    : grams && n('protein') + n('carbs') + n('fat') > grams * 1.05 ? 'The protein, carbs and fat weigh more than the serving. Check the numbers.'
    : null;
  const odd = !problem && fromMacros > 0 && kcal > 0 && (fromMacros > kcal * 1.3 + 20 || (n('protein') > 0 && n('carbs') > 0 && n('fat') > 0 && fromMacros < kcal * 0.6 - 20));
  const complete = (!!name.trim() || !!label) && parse(v.kcal) !== null && (basis === 'serving' || !!grams);

  const unread = label ? LABEL_FIELDS.filter((f) => label.values[f] == null && parse(v[f]) === null).map((f) => WORD[f]) : [];
  const misread = !!label && LABEL_FIELDS.every((f) => parse(v[f]) !== null) && !addsUp({ kcal: parse(v.kcal), carbs: parse(v.carbs), protein: parse(v.protein), fat: parse(v.fat) });

  const make = () => {
    const extra: MoreNutrients = {};
    for (const k of ['fiber', 'sugar', 'sodiumMg'] as const) if (parse(v[k]) !== null) extra[k] = n(k);
    return makeFood(old?.id ?? newId(), { name: name.trim(), kcal, ...(parse(v.protein) === null && parse(v.carbs) === null && parse(v.fat) === null ? { protein: null, carbs: null, fat: null } : { protein: n('protein'), carbs: n('carbs'), fat: n('fat') }), grams, more: extra });
  };
  const field = (k: keyof typeof v, label: string, placeholder: string) => (
    <Field label={label} value={v[k]} onChangeText={set(k)} keyboardType="decimal-pad" placeholder={placeholder} maxLength={6} />
  );

  const nameField = (
    <Field
      label={label ? 'Name (optional)' : 'Name'}
      value={name}
      onChangeText={setName}
      placeholder="e.g. Mum’s granola"
      hint={label ? 'With a name, it’s kept in My foods for next time.' : undefined}
      maxLength={80}
      style={{ flex: 0 }}
    />
  );

  return (
    <Screen edges={['bottom']}>
      {top}
      {label ? null : <ThemedText themeColor="textSecondary">Copy the numbers from a pack or a menu. Only the name and calories are needed.</ThemedText>}
      {label ? null : nameField}
      <Choice value={basis} onChange={setBasis} options={[{ value: 'serving', label: 'Per serving' }, { value: '100', label: `Per 100 ${unit}` }]} />
      <View style={styles.pair}>
        {field('kcal', 'Calories (kcal)', '250')}
        {field('grams', basis === '100' ? `Your serving (${unit})` : unit === 'ml' ? 'Serving size (ml)' : 'Serving weight (g)', basis === '100' ? '40' : 'optional')}
      </View>
      <View style={styles.pair}>
        {field('protein', 'Protein (g)', label ? '?' : '0')}
        {field('carbs', 'Carbs (g)', label ? '?' : '0')}
        {field('fat', 'Fat (g)', label ? '?' : '0')}
      </View>
      {more ? (
        <View style={styles.pair}>
          {field('fiber', 'Fibre (g)', '0')}
          {field('sugar', 'Sugar (g)', '0')}
          {field('sodiumMg', 'Sodium (mg)', '0')}
        </View>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setMore(true)} hitSlop={8} style={styles.moreLink}>
          <Icon name="plus" color={theme.text} size={16} />
          <ThemedText type="smallBold">Fibre, sugar and sodium</ThemedText>
        </Pressable>
      )}
      {complete && basis === '100' && (
        <ThemedText type="small" themeColor="textSecondary">
          One serving of {grams} {unit} is {Math.round(kcal)} kcal.
        </ThemedText>
      )}
      {problem ? <Notice tone="danger">{problem}</Notice> : unread.length ? (
        <Notice tone="warning">We couldn’t read the {unread.join(' or ')}. Copy {unread.length > 1 ? 'them' : 'it'} from the label; anything left blank counts as 0.</Notice>
      ) : misread ? (
        <Notice tone="warning">The calories don’t quite fit the protein, carbs and fat, so one of these may be misread. Fibre and sweeteners can also cause it.</Notice>
      ) : odd ? <Notice tone="warning">Those macros add up to about {Math.round(fromMacros)} kcal, not {Math.round(kcal)}. Worth a second look.</Notice> : null}
      {label && nameField}
      {onChecked ? <Button title="These match the label" onPress={() => onChecked(make())} disabled={!complete || !!problem} /> : <Finish old={old} make={make} disabled={!complete || !!problem} doubt={fromMacros > kcal * 2 + 100 ? `The protein, carbs and fat add up to about ${Math.round(fromMacros)} kcal, far more than ${Math.round(kcal)}.` : undefined} />}
      {bottom}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: Spacing.two },
  moreLink: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, alignSelf: 'flex-start' },
});
