/** Everything in "My foods": tap one to change or delete it. */
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useMyFoods } from '@/hooks/use-my-foods';
import { useTheme } from '@/hooks/use-theme';
import { myFoodHit, type MyFoodKind } from '@/lib/my-foods';

const KIND: Record<MyFoodKind, string> = { food: 'Food', recipe: 'Recipe', meal: 'Saved meal' };

export default function MyFoodsScreen() {
  const theme = useTheme();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const { mine, ready } = useMyFoods();
  const create = (kind: 'food' | 'recipe') => router.push({ pathname: '/my-food', params: { kind, ...(day ? { day } : null) } });
  if (!ready) return null;
  return (
    <Screen edges={['bottom']}>
      {mine.length ? (
        <Card style={{ gap: 0, paddingVertical: Spacing.one }}>
          {mine.map((f, i) => {
            const hit = myFoodHit(f);
            return (
              <Pressable
                key={f.id}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${f.name}`}
                onPress={() => router.push({ pathname: '/my-food', params: { id: f.id } })}
                style={({ pressed }) => [styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }, pressed && { opacity: 0.6 }]}>
                <View style={{ flex: 1 }}>
                  <ThemedText style={{ fontWeight: 600 }}>{f.name}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {KIND[f.kind]} · {hit.serving} · {hit.kcal} kcal
                  </ThemedText>
                </View>
                <Icon name="right" color={theme.textSecondary} size={18} />
              </Pressable>
            );
          })}
        </Card>
      ) : (
        <ThemedText themeColor="textSecondary">
          Keep the foods, recipes and meals you have often here, and log them in one tap. You can also press the heart on any meal.
        </ThemedText>
      )}
      <Button title="New food" onPress={() => create('food')} />
      <Button title="New recipe" variant="secondary" onPress={() => create('recipe')} />
    </Screen>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.two + 4 } });
