import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { MealReview } from '@/components/meal-review';
import { ThemedText } from '@/components/themed-text';
import { Button, Screen } from '@/components/ui';
import { Alert } from '@/lib/alert';
import { deleteMeal, getMeal, saveMeal, type Meal } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import { deletePhoto } from '@/lib/image';
import type { MealItem } from '@/lib/nutrition';

export default function MealScreen() {
  const db = useDb();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [meal, setMeal] = useState<Meal | null | undefined>(undefined);
  const [name, setName] = useState('');
  const [items, setItems] = useState<MealItem[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getMeal(db, Number(id)).then((m) => {
      setMeal(m);
      if (m) {
        setName(m.name);
        setItems(m.items);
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

  const onSave = async () => {
    setSaving(true);
    try {
      await saveMeal(db, { id: meal.id, name: name.trim() || 'Meal', items: items.filter((i) => i.grams > 0) });
      router.back();
    } finally {
      setSaving(false);
    }
  };

  const onDelete = () =>
    Alert.alert('Delete this meal?', 'This can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          deletePhoto(await deleteMeal(db, meal.id));
          router.back();
        },
      },
    ]);

  return (
    <>
      <Stack.Screen options={{ title: new Date(meal.eatenAt).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) }} />
      <MealReview
        photoUri={meal.photoUri}
        name={name}
        onName={setName}
        items={items}
        onItems={setItems}
        saveTitle="Save changes"
        onSave={onSave}
        saving={saving}
        below={<Button title="Delete meal" variant="ghost" onPress={onDelete} />}
      />
    </>
  );
}
