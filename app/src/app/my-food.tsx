/** Create or change one of "My foods": a food (numbers from a pack or menu), a recipe, or a saved meal. */
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { Icon } from '@/components/icon';
import { Finish, FoodForm } from '@/components/food-form';
import { MealEditor } from '@/components/meal-editor';
import { ThemedText } from '@/components/themed-text';
import { Card, Field, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useMyFoods } from '@/hooks/use-my-foods';
import { useTheme } from '@/hooks/use-theme';
import { makeMeal, makeRecipe, newId, type MyFood } from '@/lib/my-foods';
import { caloriesOnly, macrosKnown, totalMacros, type MealItem } from '@/lib/nutrition';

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

function ListForm({ old, kind }: { old?: MyFood; kind: 'recipe' | 'meal' }) {
  const theme = useTheme();
  const [name, setName] = useState(old?.name ?? '');
  const [items, setItems] = useState<MealItem[]>(old?.recipe?.items ?? (kind === 'meal' ? (old?.items ?? []) : []));
  const [servings, setServings] = useState(old?.recipe?.servings ?? 4);
  const kept = items.filter((i) => i.grams > 0);
  const total = totalMacros(kept);
  const known = macrosKnown({ kcal: total.kcal, kcalOnly: caloriesOnly(kept) });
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
            {known.none ? known.text : `Protein ${Math.round(total.protein / n)} g · Carbs ${Math.round(total.carbs / n)} g · Fat ${Math.round(total.fat / n)} g`}
          </ThemedText>
        </Card>
      )}
      <Finish old={old} make={make} disabled={!name.trim() || !kept.length} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  servings: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  stepper: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
