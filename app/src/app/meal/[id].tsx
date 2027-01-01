import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { MealReview } from '@/components/meal-review';
import { ThemedText } from '@/components/themed-text';
import { Button, Screen } from '@/components/ui';
import { mealLogged } from '@/hooks/use-log';
import { useMyFoods } from '@/hooks/use-my-foods';
import { offerUndo } from '@/hooks/use-undo';
import { Alert } from '@/lib/alert';
import { deleteMeal, getMeal, saveMeal, type Meal } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import { deletePhoto } from '@/lib/image';
import { commonItems, named } from '@/lib/foods';
import { makeMeal, newId, PHOTO_NOTE, withLastAmount } from '@/lib/my-foods';
import { maybeAlsoOf, withMaybeAlso, type MealItem } from '@/lib/nutrition';

export default function MealScreen() {
  const db = useDb();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [meal, setMeal] = useState<Meal | null | undefined>(undefined);
  const [name, setName] = useState('');
  const [items, setItems] = useState<MealItem[]>([]);
  /** Foods its photo may also show, until someone says; null once they have. */
  const [open, setOpen] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const { mine, last, keep, forget } = useMyFoods();

  useEffect(() => {
    getMeal(db, Number(id)).then((m) => {
      setMeal(m);
      if (m) {
        setName(m.name);
        setItems(withMaybeAlso(m.items, null));
        setOpen(maybeAlsoOf(m.items));
      }
    });
  }, [db, id]);

  if (meal === undefined) return <ActivityIndicator style={{ marginTop: 40 }} />;
  if (meal === null) {
    return (
      <Screen edges={['bottom']}>
        <ThemedText>This meal no longer exists.</ThemedText>
      </Screen>
    );
  }

  const offers = named(open ?? []).filter((g) => !items.some((i) => i.name === g.name || i.dish === g.name || (g.parts.length === 1 && i.usdaId === g.parts[0].food.fdcId)));
  // Complete once every food it offered has been added.
  const also = open && (offers.length || !open.length) ? offers.map((g) => ({ name: g.name, items: () => withLastAmount(commonItems(g, 1, 'low', PHOTO_NOTE), last) })) : undefined;

  const onSave = async () => {
    setSaving(true);
    try {
      await saveMeal(db, { id: meal.id, name: name.trim() || 'Meal', items: withMaybeAlso(items.filter((i) => i.grams > 0), also ? (open ?? []) : null) });
      router.back();
    } catch (e: any) {
      Alert.alert('Couldn’t save', String(e?.message ?? e));
    } finally {
      setSaving(false);
    }
  };

  const kept = mine.find((f) => f.name === name.trim());
  const favourite = () => (kept ? forget(kept.id) : keep(makeMeal(newId(), name.trim() || 'Meal', items.filter((i) => i.grams > 0))));

  const onDelete = async () => {
    const photo = await deleteMeal(db, meal.id);
    offerUndo({
      text: `Deleted ${meal.name}`,
      undo: async () => {
        try {
          await saveMeal(db, { name: meal.name, items: meal.items, photoUri: meal.photoUri, eatenAt: new Date(meal.eatenAt), provider: 'undo' });
          mealLogged();
        } catch (e: any) {
          Alert.alert('Couldn’t bring it back', String(e?.message ?? e));
        }
      },
      late: () => deletePhoto(photo),
    });
    router.back();
  };

  return (
    <>
      <Stack.Screen options={{ title: new Date(meal.eatenAt).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) }} />
      <MealReview
        photoUri={meal.photoUri}
        name={name}
        onName={setName}
        items={items}
        onItems={setItems}
        also={also}
        onNothingElse={() => setOpen(null)}
        saveTitle="Save changes"
        onSave={onSave}
        saving={saving}
        // Foods and recipes made by hand are deleted from My foods, not by a stray tap here.
        favourite={!!kept}
        onFavourite={kept && kept.kind !== 'meal' ? undefined : favourite}
        below={<Button title="Delete meal" variant="ghost" onPress={onDelete} />}
      />
    </>
  );
}
