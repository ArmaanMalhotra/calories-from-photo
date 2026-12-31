/** One box to search foods or describe a whole meal ("2 eggs and toast"). No key or connection needed. */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { FoodRow, SearchBox } from '@/components/food-search';
import { ThemedText } from '@/components/themed-text';
import { Button, Card } from '@/components/ui';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { describeMeal } from '@/lib/describe';
import { setDraft } from '@/lib/draft';
import { commonFoods, commonHit, describeAmount, findFoods, foodById, type FoodHit } from '@/lib/foods';
import { itemMacros, type MealItem } from '@/lib/nutrition';
import { PROVIDERS } from '@/lib/ai/providers';
import { loadAiSettings, type AiSettings } from '@/lib/settings';

const EXAMPLES = ['2 eggs and toast', 'chicken burrito bowl', 'latte and a banana'];
const POPULAR = ['Egg', 'Banana', 'Grilled chicken breast', 'White rice', 'Black coffee', 'Greek yogurt', 'Avocado toast', 'Green salad'];

export default function FoodScreen() {
  const theme = useTheme();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const [q, setQ] = useState('');
  const [settings, setSettings] = useState<AiSettings | null>(null);
  useEffect(() => {
    loadAiSettings().then(setSettings);
  }, []);

  const text = q.trim();
  const results = useMemo(() => (text ? findFoods(text, 25) : []), [text]);
  const popular = useMemo(() => commonFoods().filter((c) => POPULAR.includes(c.name)).map(commonHit), []);
  const described = useMemo(() => describeMeal(text), [text]);
  // A plain food name is a search; amounts or several foods make it a description.
  const isDescription = described.items.length > 0 && (described.items.length > 1 || /\d|^(an?|half|two|three|four)\s/i.test(text) || !results.length);

  const review = (items: MealItem[]) => {
    setDraft({ items });
    router.push({ pathname: '/scan', params: day ? { day } : {} });
  };
  const askAi = () => {
    setDraft({ note: text });
    router.push({ pathname: '/scan', params: day ? { day } : {} });
  };
  const kcal = Math.round(described.items.reduce((s, i) => s + itemMacros(i).kcal, 0));
  const list = (hits: FoodHit[]) => (
    <Card style={{ gap: 0, paddingVertical: Spacing.one }}>
      {hits.map((h, i) => (
        <FoodRow key={h.key} hit={h} first={i === 0} onPress={() => review(h.items())} />
      ))}
    </Card>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={styles.top}>
        <SearchBox value={q} onChangeText={setQ} placeholder="Search, or describe your meal" autoFocus />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        {!text && (
          <>
            <View style={styles.examples}>
              {EXAMPLES.map((e) => (
                <Pressable key={e} accessibilityRole="button" onPress={() => setQ(e)} style={[styles.example, { borderColor: theme.border }]}>
                  <ThemedText type="small">{e}</ThemedText>
                </Pressable>
              ))}
            </View>
            {list(popular)}
          </>
        )}

        {isDescription && (
          <Card style={{ gap: Spacing.two + 2 }}>
            {described.items.map((it, i) => (
              <View key={i} style={styles.line}>
                <ThemedText style={{ flex: 1, fontWeight: 600 }}>{it.name}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {describeAmount(foodById(it.usdaId), it.grams)} · {Math.round(itemMacros(it).kcal)} kcal
                </ThemedText>
              </View>
            ))}
            {described.unknown.length > 0 && (
              <ThemedText type="small" themeColor="warning">
                Not found: {described.unknown.join(', ')}. You can add it on the next screen.
              </ThemedText>
            )}
            <Button title={`Review · ${kcal} kcal`} onPress={() => review(described.items)} />
          </Card>
        )}

        {text && settings?.online ? <Button title={`Ask ${PROVIDERS[settings.provider].shortName} instead`} variant="secondary" onPress={askAi} /> : null}

        {text && results.length > 0 ? list(results) : null}
        {text && !results.length && !described.items.length ? (
          <ThemedText themeColor="textSecondary" style={{ textAlign: 'center', marginTop: Spacing.four }}>
            No matches for “{text}”. Try a simpler name, or scan the barcode if it’s packaged.
          </ThemedText>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', padding: Spacing.three, paddingBottom: Spacing.two },
  content: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', padding: Spacing.three, paddingTop: Spacing.two, gap: Spacing.three },
  examples: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  example: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two },
});
