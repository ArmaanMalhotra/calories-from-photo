/**
 * The foods in a meal, one compact row each: change the amount, swap a wrong food, remove or add.
 * Used after a scan and when editing a saved meal.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { FoodSearch } from '@/components/food-search';
import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { describeAmount, foodById, measurePortion, portionChoices, unitPortion, type CommonFood, type Food } from '@/lib/foods';
import { itemMacros, kcalRange, roundMacros, totalMacros, type MealItem } from '@/lib/nutrition';

/** Calories large, macros beside them, and the honest range underneath. */
export function MealTotals({ items }: { items: MealItem[] }) {
  const theme = useTheme();
  const t = roundMacros(totalMacros(items));
  const r = kcalRange(items);
  const macros = [
    { label: 'Protein', grams: t.protein, color: theme.protein },
    { label: 'Carbs', grams: t.carbs, color: theme.carbs },
    { label: 'Fat', grams: t.fat, color: theme.fat },
  ];
  return (
    <View style={{ gap: Spacing.two }}>
      <Card style={styles.kcalCard}>
        <View style={[styles.kcalIcon, { backgroundColor: theme.background }]}>
          <Icon name="flame" color={theme.text} size={26} />
        </View>
        <View style={{ flex: 1 }}>
          <ThemedText type="small" themeColor="textSecondary">
            Calories
          </ThemedText>
          <ThemedText style={styles.kcal} accessibilityLabel={`About ${t.kcal} calories`}>
            {t.kcal}
          </ThemedText>
        </View>
        {t.kcal > 0 && (
          <View style={{ alignItems: 'flex-end' }}>
            <ThemedText type="small" themeColor="textSecondary">
              Likely
            </ThemedText>
            <ThemedText type="small" style={{ fontWeight: 600 }}>
              {Math.round(r.low)}–{Math.round(r.high)}
            </ThemedText>
          </View>
        )}
      </Card>
      <View style={{ flexDirection: 'row', gap: Spacing.two }}>
        {macros.map((m) => (
          <Card key={m.label} style={styles.macroCard}>
            <View style={styles.macroLabel}>
              <View style={[styles.dot, { backgroundColor: m.color }]} />
              <ThemedText type="small" themeColor="textSecondary">
                {m.label}
              </ThemedText>
            </View>
            <ThemedText style={{ fontSize: 20, fontWeight: 700 }}>{m.grams} g</ThemedText>
          </Card>
        ))}
      </View>
    </View>
  );
}

function sourceText(item: MealItem): string {
  switch (item.source) {
    case 'usda':
      return `Nutrition: USDA “${item.usdaName}”`;
    case 'barcode':
      return `Nutrition: Open Food Facts${item.sourceLabel ? ` “${item.sourceLabel}”` : ''}`;
    case 'label':
      return 'Nutrition: from the label you photographed';
    default:
      return 'Nutrition: AI estimate (no close USDA match)';
  }
}

const SIZES = [
  { label: 'Small', wanted: /small|thin/i, factor: 0.6 },
  { label: 'Typical', wanted: null, factor: 1 },
  { label: 'Large', wanted: /large|thick/i, factor: 1.5 },
] as const;

/** Small / typical / large in grams, using USDA's own sizes for a food when it has them. */
function sizesFor(food: Food): { label: string; grams: number }[] {
  const typical = food.typicalGrams || unitPortion(food)?.grams || 100;
  return SIZES.map(({ label, wanted, factor }) => {
    const usda = wanted && food.portions.find((p) => wanted.test(p.label) && !/extra/i.test(p.label));
    const fits = usda && (factor < 1 ? usda.grams < typical && usda.grams > typical * 0.4 : usda.grams > typical && usda.grams < typical * 2.5);
    return { label, grams: Math.round(fits ? usda.grams : typical * factor) };
  });
}

function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? theme.text : theme.background, borderColor: selected ? theme.text : theme.border, opacity: pressed ? 0.6 : 1 },
      ]}>
      <ThemedText type="small" style={{ color: selected ? theme.background : theme.text, fontWeight: 600 }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

function ItemRow({ item, onChange, onRemove }: { item: MealItem; onChange: (next: MealItem[]) => void; onRemove: () => void }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const [swapping, setSwapping] = useState(false);
  // While typing we show the raw text; otherwise the current grams, so other controls stay in step.
  const [typing, setTyping] = useState<string | null>(null);
  const food = foodById(item.usdaId);
  const unit = food ? (unitPortion(food) ?? measurePortion(food, 'cup')) : null;
  // Half a unit at a time for anything you'd halve; whole units for small things like wings.
  const step = unit && unit.grams >= 5 ? (unit.grams >= 60 ? unit.grams / 2 : unit.grams) : item.grams < 40 ? 5 : 10;
  const kcal = Math.round(itemMacros(item).kcal);
  const m = roundMacros(itemMacros(item));
  const amount = describeAmount(food, item.grams);
  // Beside the name "Cheeseburger", "1" says as much as "1 cheeseburger" and always fits.
  const [count, ...words] = amount.split(' ');
  const sameWord = words.join(' ').replace(/s$/, '').toLowerCase() === item.name.replace(/s$/, '').toLowerCase();
  const unsure = !!item.guess && !item.dish && !!food;

  const setGrams = (g: number, confidence = item.confidence) => onChange([{ ...item, grams: Math.max(0, Math.round(g)), confidence }]);
  // Snap to whole steps so "1 medium" stays "1 medium" after going up and down.
  const bump = (dir: 1 | -1) => {
    const n = item.grams / step;
    const next = dir > 0 ? Math.floor(n + 1.01) : Math.ceil(n - 1.01);
    setGrams(Math.max(0, next) * step);
  };

  if (swapping) {
    return (
      <View style={{ gap: Spacing.two }}>
        <ThemedText type="smallBold">Change “{item.name}” to</ThemedText>
        <FoodSearch
          autoFocus
          onCancel={() => setSwapping(false)}
          onPick={(hit) => {
            const next = hit.items();
            // Keep an amount someone has set; a new food otherwise brings its own typical serving.
            onChange(next.length === 1 && item.confidence === 'high' ? [{ ...next[0], grams: item.grams }] : next);
            setSwapping(false);
          }}
        />
      </View>
    );
  }

  return (
    <View style={{ gap: Spacing.two + 2 }}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.name}, ${amount}, ${kcal} calories. ${open ? 'Hide' : 'Show'} details.`}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
          style={{ flex: 1, gap: 1 }}>
          <ThemedText style={{ fontWeight: 600 }} numberOfLines={open ? undefined : 2}>
            {item.name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {kcal} kcal
          </ThemedText>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Less ${item.name}`} onPress={() => bump(-1)} style={[styles.stepper, { backgroundColor: theme.background }]}>
          <Icon name="minus" color={theme.text} size={18} />
        </Pressable>
        <ThemedText type="small" style={styles.amount} numberOfLines={2}>
          {sameWord ? count : amount}
        </ThemedText>
        <Pressable accessibilityRole="button" accessibilityLabel={`More ${item.name}`} onPress={() => bump(1)} style={[styles.stepper, { backgroundColor: theme.background }]}>
          <Icon name="plus" color={theme.text} size={18} />
        </Pressable>
      </View>

      {unsure && food && !open && (
        <View style={styles.chips}>
          {sizesFor(food).map((s) => (
            <Chip key={s.label} label={s.label} selected={Math.abs(s.grams - item.grams) < 1} onPress={() => setGrams(s.grams)} />
          ))}
        </View>
      )}

      {open && (
        <View style={{ gap: Spacing.two + 2 }}>
          {food && (
            <View style={styles.chips}>
              {portionChoices(food).map((p) => (
                <Chip key={p.label} label={p.label} selected={Math.abs(p.grams - item.grams) < 1} onPress={() => setGrams(p.grams, 'medium')} />
              ))}
            </View>
          )}
          <View style={styles.gramsRow}>
            <TextInput
              value={typing ?? String(item.grams)}
              onFocus={() => setTyping(String(item.grams))}
              onBlur={() => setTyping(null)}
              onChangeText={(t) => {
                setTyping(t);
                const n = parseFloat(t.replace(',', '.'));
                if (Number.isFinite(n)) onChange([{ ...item, grams: Math.max(0, n), confidence: 'high' }]);
              }}
              keyboardType="number-pad"
              style={[styles.gramsInput, { color: theme.text, borderColor: theme.border }]}
              accessibilityLabel={`${item.name} in grams`}
            />
            <ThemedText type="small" themeColor="textSecondary" style={{ flex: 1 }}>
              grams · P {m.protein} · C {m.carbs} · F {m.fat}
            </ThemedText>
          </View>
          {item.note ? (
            <ThemedText type="small" themeColor="textSecondary">
              {item.note}
            </ThemedText>
          ) : null}
          <ThemedText type="small" themeColor="textSecondary">
            {sourceText(item)}
          </ThemedText>
          <View style={styles.links}>
            <Pressable accessibilityRole="button" onPress={() => setSwapping(true)} hitSlop={8}>
              <ThemedText type="smallBold">Change food</ThemedText>
            </Pressable>
            {item.source === 'usda' && item.aiPer100 && (
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() =>
                  onChange([{ ...item, per100: item.aiPer100!, source: 'ai', usdaId: undefined, usdaName: undefined, sourceLabel: undefined }])
                }>
                <ThemedText type="smallBold">Use the AI’s numbers</ThemedText>
              </Pressable>
            )}
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${item.name}`} onPress={onRemove} hitSlop={8}>
              <ThemedText type="smallBold" themeColor="danger">
                Remove
              </ThemedText>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

export function MealEditor({
  items,
  onChange,
  suggestions,
}: {
  items: MealItem[];
  onChange: (items: MealItem[]) => void;
  /** Other foods the photo might show, offered first when adding one. */
  suggestions?: CommonFood[];
}) {
  const theme = useTheme();
  const [adding, setAdding] = useState(false);
  // Stable keys so editing one row doesn't close the others.
  const [keys, setKeys] = useState(() => items.map((_, i) => i));
  const [nextKey, setNextKey] = useState(items.length);

  const replace = (idx: number, next: MealItem[]) => {
    if (next.length > 1) {
      setKeys((k) => [...k.slice(0, idx + 1), ...next.slice(1).map((_, i) => nextKey + i), ...k.slice(idx + 1)]);
      setNextKey((n) => n + next.length);
    }
    onChange([...items.slice(0, idx), ...next, ...items.slice(idx + 1)]);
  };
  const remove = (idx: number) => {
    setKeys((k) => k.filter((_, i) => i !== idx));
    onChange(items.filter((_, i) => i !== idx));
  };

  return (
    <Card style={{ gap: 0, paddingVertical: Spacing.one }}>
      {items.map((it, i) => (
        <View key={keys[i] ?? `extra-${i}`} style={[styles.item, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }]}>
          <ItemRow item={it} onChange={(n) => replace(i, n)} onRemove={() => remove(i)} />
        </View>
      ))}
      <View style={[styles.item, items.length > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }]}>
        {adding ? (
          <FoodSearch
            autoFocus
            suggestions={suggestions}
            onCancel={() => setAdding(false)}
            onPick={(hit) => {
              const next = hit.items();
              setKeys((k) => [...k, ...next.map((_, i) => nextKey + i)]);
              setNextKey((n) => n + next.length);
              onChange([...items, ...next]);
              setAdding(false);
            }}
          />
        ) : (
          <Pressable accessibilityRole="button" onPress={() => setAdding(true)} style={styles.addRow}>
            <Icon name="plus" color={theme.text} size={18} />
            <ThemedText style={{ fontWeight: 600 }}>Add {items.length ? 'another' : 'a'} food</ThemedText>
          </Pressable>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  kcalCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  kcalIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  kcal: { fontSize: 38, lineHeight: 42, fontWeight: 700, fontVariant: ['tabular-nums'] },
  macroCard: { flex: 1, padding: Spacing.two + 4, gap: 2 },
  macroLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  item: { paddingVertical: Spacing.two + 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  stepper: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  amount: { width: 86, textAlign: 'center', fontWeight: 600, lineHeight: 17 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  gramsRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  gramsInput: { width: 76, height: 40, borderWidth: 1, borderRadius: 10, textAlign: 'center', fontSize: 16, fontWeight: 600 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.four },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 32 },
});
