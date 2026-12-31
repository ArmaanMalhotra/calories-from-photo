/** Create or change one of "My foods": a food (numbers from a pack or menu), a recipe, or a saved meal. */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { MealEditor } from '@/components/meal-editor';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Choice, Field, Notice, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useMyFoods } from '@/hooks/use-my-foods';
import { useTheme } from '@/hooks/use-theme';
import { Alert } from '@/lib/alert';
import { setDraft } from '@/lib/draft';
import { makeFood, makeMeal, makeRecipe, newId, toForm, type MyFood } from '@/lib/my-foods';
import { totalMacros, type MealItem, type MoreNutrients } from '@/lib/nutrition';

type Kind = MyFood['kind'];
const TITLE: Record<Kind, [string, string]> = { food: ['New food', 'Edit food'], recipe: ['New recipe', 'Edit recipe'], meal: ['New meal', 'Edit saved meal'] };

export default function MyFoodScreen() {
  const { id, kind, name } = useLocalSearchParams<{ id?: string; kind?: Kind; name?: string }>();
  const { mine, ready } = useMyFoods();
  if (!ready) return null;
  const old = mine.find((f) => f.id === id);
  const k = old?.kind ?? (kind === 'recipe' ? 'recipe' : 'food');
  return (
    <>
      <Stack.Screen options={{ title: TITLE[k][old ? 1 : 0] }} />
      {k === 'food' ? <FoodForm key={id} old={old} suggestedName={name} /> : <ListForm key={id} old={old} kind={k} />}
    </>
  );
}

/** Save buttons: a new food is usually wanted right away. */
function Finish({ old, make, disabled }: { old?: MyFood; make: () => MyFood; disabled: boolean }) {
  const { keep, forget } = useMyFoods();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const [busy, setBusy] = useState(false);
  const save = (log: boolean) => async () => {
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

function FoodForm({ old, suggestedName }: { old?: MyFood; suggestedName?: string }) {
  const theme = useTheme();
  const from = old && toForm(old);
  const [name, setName] = useState(from?.name ?? suggestedName ?? '');
  const [basis, setBasis] = useState<'serving' | '100'>('serving');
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
  const complete = !!name.trim() && parse(v.kcal) !== null && (basis === 'serving' || !!grams);

  const make = () => {
    const extra: MoreNutrients = {};
    for (const k of ['fiber', 'sugar', 'sodiumMg'] as const) if (parse(v[k]) !== null) extra[k] = n(k);
    return makeFood(old?.id ?? newId(), { name: name.trim(), kcal, protein: n('protein'), carbs: n('carbs'), fat: n('fat'), grams, more: extra });
  };
  const field = (k: keyof typeof v, label: string, placeholder: string) => (
    <Field label={label} value={v[k]} onChangeText={set(k)} keyboardType="decimal-pad" placeholder={placeholder} maxLength={6} />
  );

  return (
    <Screen edges={['bottom']}>
      <ThemedText themeColor="textSecondary">Copy the numbers from a pack or a menu. Only the name and calories are needed.</ThemedText>
      <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Mum’s granola" maxLength={80} style={{ flex: 0 }} />
      <Choice value={basis} onChange={setBasis} options={[{ value: 'serving', label: 'Per serving' }, { value: '100', label: 'Per 100 g' }]} />
      <View style={styles.pair}>
        {field('kcal', 'Calories (kcal)', '250')}
        {field('grams', basis === '100' ? 'Your serving (g)' : 'Serving weight (g)', basis === '100' ? '40' : 'optional')}
      </View>
      <View style={styles.pair}>
        {field('protein', 'Protein (g)', '0')}
        {field('carbs', 'Carbs (g)', '0')}
        {field('fat', 'Fat (g)', '0')}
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
          One serving of {grams} g is {Math.round(kcal)} kcal.
        </ThemedText>
      )}
      {problem ? <Notice tone="danger">{problem}</Notice> : odd ? <Notice tone="warning">Those macros add up to about {Math.round(fromMacros)} kcal, not {Math.round(kcal)}. Worth a second look.</Notice> : null}
      <Finish old={old} make={make} disabled={!complete || !!problem} />
    </Screen>
  );
}

function ListForm({ old, kind }: { old?: MyFood; kind: 'recipe' | 'meal' }) {
  const theme = useTheme();
  const [name, setName] = useState(old?.name ?? '');
  const [items, setItems] = useState<MealItem[]>(old?.recipe?.items ?? (kind === 'meal' ? (old?.items ?? []) : []));
  const [servings, setServings] = useState(old?.recipe?.servings ?? 4);
  const kept = items.filter((i) => i.grams > 0);
  const total = totalMacros(kept);
  const n = kind === 'recipe' ? servings : 1;
  const make = () => (kind === 'recipe' ? makeRecipe(old?.id ?? newId(), name.trim(), kept, servings) : makeMeal(old?.id ?? newId(), name.trim(), kept));
  const step = (d: number) => setServings((s) => Math.min(50, Math.max(1, s + d)));
  return (
    <Screen edges={['bottom']}>
      <Field label="Name" value={name} onChangeText={setName} placeholder={kind === 'recipe' ? 'e.g. Lentil soup' : 'e.g. Usual breakfast'} maxLength={80} style={{ flex: 0 }} />
      {kind === 'recipe' && (
        <>
          <Card style={styles.servings}>
            <ThemedText style={{ flex: 1, fontWeight: 600 }}>Servings it makes</ThemedText>
            <Pressable accessibilityRole="button" accessibilityLabel="Fewer servings" onPress={() => step(-1)} style={[styles.stepper, { backgroundColor: theme.background }]}>
              <Icon name="minus" color={theme.text} size={18} />
            </Pressable>
            <ThemedText style={{ fontWeight: 700, minWidth: 28, textAlign: 'center' }}>{servings}</ThemedText>
            <Pressable accessibilityRole="button" accessibilityLabel="More servings" onPress={() => step(1)} style={[styles.stepper, { backgroundColor: theme.background }]}>
              <Icon name="plus" color={theme.text} size={18} />
            </Pressable>
          </Card>
          <ThemedText type="smallBold">Everything that goes in the pot</ThemedText>
        </>
      )}
      <MealEditor items={items} onChange={setItems} />
      {kept.length > 0 && (
        <Card>
          <ThemedText style={{ fontWeight: 700, fontSize: 20 }}>
            {Math.round(total.kcal / n)} kcal{kind === 'recipe' ? ' per serving' : ''}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Protein {Math.round(total.protein / n)} g · Carbs {Math.round(total.carbs / n)} g · Fat {Math.round(total.fat / n)} g
          </ThemedText>
        </Card>
      )}
      <Finish old={old} make={make} disabled={!name.trim() || !kept.length} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: Spacing.two },
  moreLink: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, alignSelf: 'flex-start' },
  servings: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  stepper: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
