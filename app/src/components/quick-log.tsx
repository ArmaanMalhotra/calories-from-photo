/** Today's one-tap row: what someone usually has around now, and their saved meals. Hidden until there is any. */
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Alert } from '@/lib/alert';
import { addDays, dayKey, deleteMeal, getExtras, getPastMeals, relogMeal, saveMeal } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import { quickMeals, type Quick } from '@/lib/my-foods';

/** `after` changes whenever the log has been read again; `onChange` asks for that. */
export function QuickLog({ after, onChange }: { after: unknown; onChange: () => void }) {
  const db = useDb();
  const theme = useTheme();
  const [quick, setQuick] = useState<Quick[]>([]);
  const [added, setAdded] = useState<{ id: number; name: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    const today = dayKey();
    Promise.all([getPastMeals(db, addDays(today, -30)), getExtras(db)]).then(([past, extras]) => {
      if (active) setQuick(quickMeals(past, extras.foods, today));
    });
    return () => {
      active = false;
    };
  }, [db, after]);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const note = (a: typeof added) => {
    if (timer.current) clearTimeout(timer.current);
    setAdded(a);
    if (a) timer.current = setTimeout(() => setAdded(null), 8000);
  };
  const log = async (q: Quick) => {
    try {
      const id = 'mealId' in q ? await relogMeal(db, q.mealId, new Date()) : await saveMeal(db, { name: q.name, items: q.mine.items, provider: 'mine' });
      if (id != null) note({ id, name: q.name });
      onChange();
    } catch (e: any) {
      Alert.alert('Couldn’t save', String(e?.message ?? e));
    }
  };
  const undo = async () => {
    if (added) await deleteMeal(db, added.id);
    note(null);
    onChange();
  };

  if (!quick.length && !added) return null;
  return (
    <View style={{ gap: Spacing.two }}>
      <View style={styles.head}>
        <ThemedText accessibilityRole="header" style={{ fontWeight: 700 }}>
          Quick add
        </ThemedText>
        {added && (
          <View style={styles.added} accessibilityLiveRegion="polite">
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={{ flexShrink: 1 }}>
              Added {added.name}
            </ThemedText>
            <Pressable accessibilityRole="button" accessibilityLabel={`Undo adding ${added.name}`} onPress={undo} hitSlop={12}>
              <ThemedText type="smallBold">Undo</ThemedText>
            </Pressable>
          </View>
        )}
      </View>
      {quick.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.row} keyboardShouldPersistTaps="handled">
          {quick.map((q) => (
            <Pressable
              key={q.key}
              accessibilityRole="button"
              accessibilityLabel={`Log ${q.name}, ${q.kcal} calories`}
              onPress={() => log(q)}
              style={({ pressed }) => [styles.chip, { backgroundColor: theme.backgroundElement, opacity: pressed ? 0.6 : 1 }]}>
              <View style={{ flexShrink: 1 }}>
                <ThemedText type="smallBold" numberOfLines={1}>
                  {q.name}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {q.kcal} kcal
                </ThemedText>
              </View>
              <Icon name="plus" color={theme.text} size={18} />
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three, minHeight: 24 },
  added: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexShrink: 1 },
  bleed: { marginHorizontal: -Spacing.three },
  row: { gap: Spacing.two, paddingHorizontal: Spacing.three },
  chip: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, maxWidth: 210 },
});
