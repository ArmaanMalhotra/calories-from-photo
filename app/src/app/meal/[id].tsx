import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput } from 'react-native';

import { MealEditor, MealTotals } from '@/components/meal-editor';
import { ThemedText } from '@/components/themed-text';
import { Button, Screen } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { Alert } from '@/lib/alert';
import { deleteMeal, getMeal, saveMeal, type Meal } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import { deletePhoto } from '@/lib/image';
import type { MealItem } from '@/lib/nutrition';

export default function MealScreen() {
  const db = useDb();
  const theme = useTheme();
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
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: new Date(meal.eatenAt).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) }} />
      {meal.photoUri && <Image source={{ uri: meal.photoUri }} style={styles.photo} contentFit="cover" />}
      <TextInput value={name} onChangeText={setName} style={[styles.name, { color: theme.text }]} accessibilityLabel="Meal name" />
      <MealTotals items={items} />
      <MealEditor items={items} onChange={setItems} />
      <Button title="Save changes" onPress={onSave} loading={saving} />
      <Button title="Delete meal" variant="danger" onPress={onDelete} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', height: 200, borderRadius: 16 },
  name: { fontSize: 24, fontWeight: 700 },
});
