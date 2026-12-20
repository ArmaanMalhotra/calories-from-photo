/**
 * Editable list of foods in a meal: adjust grams, fix the database match, remove or add items.
 * Used after a scan and when editing a saved meal.
 */
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card, Field } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { itemMacros, kcalRange, roundMacros, totalMacros, type MealItem } from '@/lib/nutrition';
import { searchFoods, type UsdaFood } from '@/lib/usda';

export function MealTotals({ items }: { items: MealItem[] }) {
  const theme = useTheme();
  const t = roundMacros(totalMacros(items));
  const r = kcalRange(items);
  return (
    <Card style={{ alignItems: 'center' }}>
      <ThemedText style={{ fontSize: 44, lineHeight: 50, fontWeight: 700 }} accessibilityLabel={`About ${t.kcal} calories`}>
        {t.kcal} kcal
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Likely between {Math.round(r.low)} and {Math.round(r.high)} kcal
      </ThemedText>
      <View style={{ flexDirection: 'row', gap: Spacing.four, marginTop: Spacing.one }}>
        <ThemedText style={{ color: theme.protein, fontWeight: 600 }}>P {t.protein} g</ThemedText>
        <ThemedText style={{ color: theme.carbs, fontWeight: 600 }}>C {t.carbs} g</ThemedText>
        <ThemedText style={{ color: theme.fat, fontWeight: 600 }}>F {t.fat} g</ThemedText>
      </View>
    </Card>
  );
}

function sourceText(item: MealItem): string {
  switch (item.source) {
    case 'usda':
      return `Nutrition from USDA: ${item.usdaName}`;
    case 'barcode':
      return `Nutrition from Open Food Facts${item.sourceLabel ? `: ${item.sourceLabel}` : ''}`;
    case 'label':
      return `Nutrition from the label you photographed${item.sourceLabel ? ` (${item.sourceLabel})` : ''}`;
    default:
      return 'Nutrition: AI estimate (no close USDA match)';
  }
}

function fromUsda(food: UsdaFood, base?: Partial<MealItem>): MealItem {
  return {
    name: base?.name ?? food.name.split(',')[0],
    grams: base?.grams ?? (food.portionGrams || 100),
    per100: food.per100,
    source: 'usda',
    usdaId: food.fdcId,
    usdaName: food.name,
    usdaSearch: base?.usdaSearch ?? food.name,
    confidence: base?.confidence ?? 'high',
    note: base?.note,
    isHiddenFat: base?.isHiddenFat,
    aiPer100: base?.aiPer100,
  };
}

function FoodSearch({ initial, onPick, onCancel }: { initial: string; onPick: (f: UsdaFood) => void; onCancel: () => void }) {
  const theme = useTheme();
  const [q, setQ] = useState(initial);
  const results = useMemo(() => searchFoods(q, 8), [q]);
  return (
    <View style={{ gap: Spacing.two }}>
      <Field value={q} onChangeText={setQ} placeholder="Search foods, e.g. “rice white cooked”" autoFocus autoCorrect={false} />
      {results.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          No matches. Try simpler words (main food first).
        </ThemedText>
      ) : (
        results.map(({ food }) => (
          <Pressable
            key={food.fdcId}
            accessibilityRole="button"
            onPress={() => onPick(food)}
            style={({ pressed }) => [styles.result, { borderColor: theme.border, opacity: pressed ? 0.6 : 1 }]}>
            <ThemedText type="small" style={{ flex: 1 }}>
              {food.name}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {Math.round(food.per100.kcal)} kcal/100 g
            </ThemedText>
          </Pressable>
        ))
      )}
      <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={8}>
        <ThemedText type="linkPrimary">Cancel</ThemedText>
      </Pressable>
    </View>
  );
}

function ItemCard({
  item,
  onChange,
  onRemove,
}: {
  item: MealItem;
  onChange: (next: MealItem) => void;
  onRemove: () => void;
}) {
  const theme = useTheme();
  const [matching, setMatching] = useState(false);
  // While the user is typing we show their raw text; otherwise always show the current grams,
  // so changes made elsewhere (stepper, portion buttons) are reflected.
  const [typing, setTyping] = useState<string | null>(null);
  const m = roundMacros(itemMacros(item));
  const step = item.grams < 40 ? 5 : 10;

  const setGrams = (g: number) => onChange({ ...item, grams: Math.max(0, Math.round(g)) });

  const confColor = item.confidence === 'high' ? theme.accent : item.confidence === 'medium' ? theme.warning : theme.danger;

  return (
    <Card>
      <View style={styles.itemHeader}>
        <TextInput
          value={item.name}
          onChangeText={(name) => onChange({ ...item, name })}
          style={[styles.nameInput, { color: theme.text }]}
          accessibilityLabel="Food name"
        />
        <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${item.name}`} onPress={onRemove} hitSlop={10}>
          <ThemedText themeColor="textSecondary" style={{ fontSize: 20 }}>
            ✕
          </ThemedText>
        </Pressable>
      </View>

      <View style={styles.gramsRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Decrease by ${step} grams`}
          onPress={() => setGrams(item.grams - step)}
          style={[styles.stepper, { backgroundColor: theme.backgroundSelected }]}>
          <ThemedText style={{ fontSize: 22 }}>−</ThemedText>
        </Pressable>
        <TextInput
          value={typing ?? String(item.grams)}
          onFocus={() => setTyping(String(item.grams))}
          onBlur={() => setTyping(null)}
          onChangeText={(t) => {
            setTyping(t);
            const n = parseFloat(t);
            if (Number.isFinite(n)) onChange({ ...item, grams: Math.max(0, n) });
          }}
          keyboardType="number-pad"
          style={[styles.gramsInput, { color: theme.text, borderColor: theme.border }]}
          accessibilityLabel="Grams"
        />
        <ThemedText themeColor="textSecondary">g</ThemedText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Increase by ${step} grams`}
          onPress={() => setGrams(item.grams + step)}
          style={[styles.stepper, { backgroundColor: theme.backgroundSelected }]}>
          <ThemedText style={{ fontSize: 22 }}>+</ThemedText>
        </Pressable>
        <View style={{ flex: 1 }} />
        <ThemedText style={{ fontWeight: 700 }}>{m.kcal} kcal</ThemedText>
      </View>

      <ThemedText type="small" themeColor="textSecondary">
        P {m.protein} g · C {m.carbs} g · F {m.fat} g
      </ThemedText>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, alignItems: 'center' }}>
        <View style={[styles.badge, { borderColor: confColor }]}>
          <ThemedText type="small" style={{ color: confColor }}>
            {item.confidence} confidence
          </ThemedText>
        </View>
        {item.isHiddenFat && (
          <View style={[styles.badge, { borderColor: theme.textSecondary }]}>
            <ThemedText type="small" themeColor="textSecondary">
              likely hidden fat
            </ThemedText>
          </View>
        )}
      </View>

      <ThemedText type="small" themeColor="textSecondary">
        {sourceText(item)}
      </ThemedText>
      {item.note ? (
        <ThemedText type="small" themeColor="textSecondary" style={{ fontStyle: 'italic' }}>
          {item.note}
        </ThemedText>
      ) : null}

      {matching ? (
        <FoodSearch
          initial={item.usdaSearch || item.name}
          onCancel={() => setMatching(false)}
          onPick={(food) => {
            onChange(fromUsda(food, item));
            setMatching(false);
          }}
        />
      ) : (
        <View style={{ flexDirection: 'row', gap: Spacing.three }}>
          <Pressable accessibilityRole="button" onPress={() => setMatching(true)} hitSlop={8}>
            <ThemedText type="linkPrimary">Change food match</ThemedText>
          </Pressable>
          {item.source === 'usda' && item.aiPer100 && (
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() =>
                onChange({ ...item, per100: item.aiPer100!, source: 'ai', usdaId: undefined, usdaName: undefined, sourceLabel: undefined })
              }>
              <ThemedText type="linkPrimary">Use AI estimate</ThemedText>
            </Pressable>
          )}
        </View>
      )}
    </Card>
  );
}

export function MealEditor({ items, onChange }: { items: MealItem[]; onChange: (items: MealItem[]) => void }) {
  const [adding, setAdding] = useState(false);
  // Stable keys so editing one card doesn't remount the others.
  const [keys, setKeys] = useState(() => items.map((_, i) => i));
  const [nextKey, setNextKey] = useState(items.length);

  const update = (idx: number, next: MealItem) => onChange(items.map((it, i) => (i === idx ? next : it)));
  const remove = (idx: number) => {
    setKeys((k) => k.filter((_, i) => i !== idx));
    onChange(items.filter((_, i) => i !== idx));
  };
  const add = (food: UsdaFood) => {
    setKeys((k) => [...k, nextKey]);
    setNextKey((n) => n + 1);
    onChange([...items, fromUsda(food)]);
    setAdding(false);
  };

  return (
    <View style={{ gap: Spacing.three }}>
      {items.map((it, i) => (
        <ItemCard key={keys[i] ?? `extra-${i}`} item={it} onChange={(n) => update(i, n)} onRemove={() => remove(i)} />
      ))}
      <Card>
        {adding ? (
          <FoodSearch initial="" onPick={add} onCancel={() => setAdding(false)} />
        ) : (
          <Pressable accessibilityRole="button" onPress={() => setAdding(true)}>
            <ThemedText type="linkPrimary" style={{ fontSize: 16 }}>
              ＋ Add a food the AI missed
            </ThemedText>
          </Pressable>
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  itemHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  nameInput: { flex: 1, fontSize: 17, fontWeight: 600, paddingVertical: 2 },
  gramsRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  stepper: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  gramsInput: {
    minWidth: 64,
    height: 40,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: 600,
  },
  badge: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1 },
  result: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
