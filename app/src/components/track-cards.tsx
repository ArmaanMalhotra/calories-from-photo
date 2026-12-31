/** Today's optional cards: fibre, sugar and sodium; water; exercise. Each is off until switched on in Settings. */
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Extras } from '@/lib/extras';
import { moreFor, totalMore } from '@/lib/my-foods';
import type { MealItem } from '@/lib/nutrition';

/** US Daily Values, for adults and children over 4 (FDA). Total sugar has none. */
const DAILY = { fiber: 28, sodiumMg: 2300 };
const OZ = 29.5735;

export function MoreNutrientsCard({ items }: { items: MealItem[] }) {
  const t = totalMore(items);
  const known = items.filter((i) => moreFor(i).sodiumMg !== undefined).length;
  const cells = [
    { label: 'Fibre', value: t.fiber, unit: 'g', of: DAILY.fiber },
    { label: 'Sugar', value: t.sugar, unit: 'g' },
    { label: 'Sodium', value: t.sodiumMg, unit: 'mg', of: DAILY.sodiumMg },
  ];
  return (
    <Card style={{ gap: Spacing.two }}>
      <View style={{ flexDirection: 'row', gap: Spacing.two }}>
        {cells.map((c) => (
          <View key={c.label} style={{ flex: 1 }}>
            <ThemedText type="small" themeColor="textSecondary">
              {c.label}
            </ThemedText>
            <ThemedText style={styles.number}>
              {c.value === undefined && items.length ? '–' : Math.round(c.value ?? 0).toLocaleString()} <ThemedText type="small">{c.unit}</ThemedText>
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {c.of ? `of ${c.of.toLocaleString()} ${c.unit}` : ' '}
            </ThemedText>
          </View>
        ))}
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {known < items.length ? `Known for ${known} of ${items.length} foods, so the true totals are higher. ` : ''}Compared with US Daily Values.
      </ThemedText>
    </Card>
  );
}

export function WaterCard({ ml, imperial, onChange }: { ml: number; imperial: boolean; onChange: (ml: number) => void }) {
  const theme = useTheme();
  const glass = imperial ? 8 * OZ : 250;
  const shown = imperial ? `${Math.round(ml / OZ)} fl oz` : ml >= 1000 ? `${(ml / 1000).toFixed(2).replace(/0$/, '')} L` : `${Math.round(ml)} ml`;
  const round = [styles.round, { backgroundColor: theme.background }];
  return (
    <Card style={styles.row}>
      <Icon name="drop" color={theme.fat} />
      <View style={{ flex: 1 }}>
        <ThemedText style={{ fontWeight: 700 }}>{shown}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Water · a glass is {imperial ? '8 fl oz' : '250 ml'}
        </ThemedText>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Remove a glass of water" disabled={ml <= 0} onPress={() => onChange(Math.max(0, ml - glass))} style={[round, ml <= 0 && { opacity: 0.4 }]}>
        <Icon name="minus" color={theme.text} size={18} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Add a glass of water" onPress={() => onChange(ml + glass)} style={round}>
        <Icon name="plus" color={theme.text} size={18} />
      </Pressable>
    </Card>
  );
}

export function ExerciseCard({ list, day, onRemove }: { list: Extras['exercise']; day?: string; onRemove: (id: string) => void }) {
  const theme = useTheme();
  const kcal = list.reduce((s, x) => s + x.kcal, 0);
  return (
    <Card style={{ gap: Spacing.two }}>
      <View style={styles.row}>
        <Icon name="move" color={theme.accent} />
        <View style={{ flex: 1 }}>
          <ThemedText style={{ fontWeight: 700 }}>{list.length ? `About ${kcal} kcal used` : 'Exercise'}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {list.length ? 'Exercise' : 'Nothing added'}
          </ThemedText>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Add exercise" onPress={() => router.push({ pathname: '/exercise', params: day ? { day } : {} })} style={[styles.round, { backgroundColor: theme.background }]}>
          <Icon name="plus" color={theme.text} size={18} />
        </Pressable>
      </View>
      {list.map((x) => (
        <View key={x.id} style={styles.row}>
          <ThemedText type="small" style={{ flex: 1 }}>
            {x.name}
            {x.minutes ? ` · ${x.minutes} min` : ''} · {x.kcal} kcal
          </ThemedText>
          <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${x.name}`} onPress={() => onRemove(x.id)} hitSlop={12} style={{ paddingHorizontal: 11 }}>
            <Icon name="close" color={theme.textSecondary} size={16} />
          </Pressable>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  number: { fontSize: 20, fontWeight: 700, fontVariant: ['tabular-nums'] },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
