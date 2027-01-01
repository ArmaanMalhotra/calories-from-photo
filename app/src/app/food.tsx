/** One box to search foods or describe a whole meal ("2 eggs and toast"). No key or connection needed. */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { FoodRow, SearchBox } from '@/components/food-search';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Notice } from '@/components/ui';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useMyFoods } from '@/hooks/use-my-foods';
import { useTheme } from '@/hooks/use-theme';
import { Alert } from '@/lib/alert';
import { eatenAtFor, saveMeal } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import { mealNameFor } from '@/lib/meal-name';
import { answer, describeMeal, type Question } from '@/lib/describe';
import { setDraft } from '@/lib/draft';
import { commonFoods, commonHit, findFoods, type FoodHit } from '@/lib/foods';
import { findMine, itemAmount, myFoodHit, withUsualAmount } from '@/lib/my-foods';
import { itemMacros, mealProblem, type MealItem } from '@/lib/nutrition';
import { isSugarFree, plainWords } from '@/lib/plain-words';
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

  const [saving, setSaving] = useState(false);
  const db = useDb();

  const text = q.trim();
  const { mine, last } = useMyFoods();
  const own = useMemo(() => (text ? findMine(mine, text) : mine.slice(0, 5).map(myFoodHit)), [text, mine]);
  const words = useMemo(() => plainWords(text.toLowerCase()), [text]);
  const noSugar = words.includes('nosugar');
  const results = useMemo(
    () =>
      text
        ? findFoods(text, noSugar ? 100 : 25)
            // Someone avoiding sugar shouldn't have to spot which of these has it.
            .filter((h) => !noSugar || isSugarFree(h.name))
            .slice(0, 25)
            .map((h) => withUsualAmount(h, last))
        : [],
    [text, last, noSugar]
  );
  const popular = useMemo(() => commonFoods().filter((c) => POPULAR.includes(c.name)).map((c) => withUsualAmount(commonHit(c), last)), [last]);
  const [choice, setChoice] = useState<{ text: string; option: Question['options'][number] } | null>(null);
  const read = useMemo(() => describeMeal(text), [text]);
  const { question } = read;
  const chosen = choice?.text === text ? choice.option : null;
  const described = question && chosen ? answer(read, chosen) : read;
  const waiting = !!question && !chosen;
  // A plain food name is a search; amounts, several foods or something to point out make it a description.
  const spelledOut = noSugar || words.includes('nondairy') || /\b(no|without|w\/o|hold|minus|free|diet|calories?|k?cals?|kj)\b/i.test(text);
  const isDescription =
    !!described.problem ||
    (described.items.length > 0 && (described.items.length > 1 || /\d|^(an?|half|two|three|four|quarter|whole|third|small|medium|large|big|pint|glass|cup|bowl|slice)\s/i.test(text) || !!question || spelledOut || !!described.notes || !results.length));
  const look = described.unknown.length > 0 || !!described.unsure;
  const problem = described.problem ? { stop: true, text: described.problem } : waiting ? null : mealProblem(described.items);

  const params = day ? { day } : {};
  const review = (items: MealItem[]) => {
    setDraft({ items });
    router.push({ pathname: '/scan', params });
  };
  const ready = isDescription && !waiting && !problem?.stop && described.items.length > 0;
  const save = async () => {
    setSaving(true);
    try {
      await saveMeal(db, { name: mealNameFor(described.items), items: described.items, eatenAt: eatenAtFor(day), provider: 'search' });
      router.dismissAll();
    } catch (e: any) {
      Alert.alert('Couldn’t save', String(e?.message ?? e));
    } finally {
      setSaving(false);
    }
  };
  const askAi = () => {
    setDraft({ note: text });
    router.push({ pathname: '/scan', params });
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
        <SearchBox value={q} onChangeText={setQ} placeholder="Search, or describe your meal" autoFocus onSubmit={ready ? () => review(described.items) : undefined} />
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
            <View style={styles.head}>
              <ThemedText accessibilityRole="header" style={{ fontWeight: 700 }}>
                My foods
              </ThemedText>
              <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/my-foods', params })} hitSlop={12}>
                <ThemedText type="smallBold">{mine.length ? 'See all and add' : 'Add your own'}</ThemedText>
              </Pressable>
            </View>
            {own.length > 0 && list(own)}
            <ThemedText accessibilityRole="header" style={{ fontWeight: 700 }}>
              Everyday foods
            </ThemedText>
            {list(popular)}
          </>
        )}

        {text && own.length > 0 ? list(own) : null}
        {isDescription && (
          <Card style={{ gap: Spacing.two + 2 }}>
            {described.items.map((it, i) => (
              <View key={i} style={styles.line}>
                <ThemedText style={{ flex: 1, fontWeight: 600 }}>{it.name}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {waiting && question.item === i ? '? kcal' : `${itemAmount(it)} · ${Math.round(itemMacros(it).kcal)} kcal`}
                </ThemedText>
              </View>
            ))}
            {question && (
              <View style={{ gap: Spacing.two }}>
                <ThemedText type="small" themeColor="textSecondary">
                  {question.text}
                </ThemedText>
                <View style={styles.examples} accessibilityRole="radiogroup" accessibilityLabel={question.text}>
                  {question.options.map((o) => {
                    const on = chosen?.label === o.label;
                    return (
                      <Pressable
                        key={o.label}
                        accessibilityRole="radio"
                        aria-checked={on}
                        onPress={() => setChoice({ text, option: o })}
                        style={[styles.example, { borderColor: on ? theme.text : theme.border, backgroundColor: on ? theme.text : theme.background }]}>
                        <ThemedText type="small" style={{ fontWeight: 600, color: on ? theme.background : theme.text }}>
                          {o.label}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
            {described.unknown.length > 0 && (
              <ThemedText type="small" themeColor="warning">
                Not found: {described.unknown.join(', ')}. You can add it on the next screen.
              </ThemedText>
            )}
            {described.notes?.map((n) => (
              <ThemedText key={n} type="small" themeColor="warning">
                {n}
              </ThemedText>
            ))}
            {problem && <Notice tone={problem.stop ? 'danger' : 'warning'}>{problem.text}</Notice>}
            {waiting ? <Button title="Choose one to continue" disabled onPress={() => {}} /> : ready && (
              <>
                {/* Something missing, or a doubtful total, is worth the longer way round. */}
                {!look && !problem && <Button title={`Save · ${kcal} kcal`} onPress={save} loading={saving} />}
                <Button
                  title={look || problem ? `Check and save · ${kcal} kcal` : 'Change amounts or foods'}
                  variant={look || problem ? 'primary' : 'secondary'}
                  onPress={() => review(described.items)}
                />
              </>
            )}
          </Card>
        )}

        {text && settings?.online ? <Button title={`Ask ${PROVIDERS[settings.provider].shortName} instead`} variant="secondary" onPress={askAi} /> : null}

        {/* Results for "toast without butter" are foods with butter in the name. */}
        {text && results.length > 0 && (noSugar || !spelledOut || !isDescription) ? list(results) : null}
        {text && !results.length && !described.items.length && !own.length ? (
          <View style={{ gap: Spacing.three, marginTop: Spacing.four }}>
            <ThemedText themeColor="textSecondary" style={{ textAlign: 'center' }}>
              No matches for “{text}”. Try a simpler name, scan the barcode if it’s packaged, or add it yourself.
            </ThemedText>
            <Button title="Add it as my own food" variant="secondary" onPress={() => router.push({ pathname: '/my-food', params: { kind: 'food', name: text, ...params } })} />
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', padding: Spacing.three, paddingBottom: Spacing.two },
  content: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', padding: Spacing.three, paddingTop: Spacing.two, gap: Spacing.three },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  examples: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  example: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two },
});
