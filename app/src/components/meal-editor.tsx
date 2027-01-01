/**
 * The foods in a meal, one compact row each: change the amount, swap a wrong food, remove or add.
 * Used after a scan and when editing a saved meal.
 */
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { FoodSearch } from '@/components/food-search';
import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { besideGrams, foodById, measurePortion, portionChoices, sizesFor, sizeSource, unitPortion, type CommonFood } from '@/lib/foods';
import { itemAmount, LAST_TIME, PHOTO_NOTE, unchecked } from '@/lib/my-foods';
import { shared } from '@/lib/shared-plate';
import { pressedState } from '@/lib/pressed';
import { CALORIES_ONLY, caloriesOnly, itemMacros, kcalRange, macrosKnown, roundMacros, totalMacros, type MealItem } from '@/lib/nutrition';

/** Calories large, macros beside them, and the honest range underneath. */
function MealTotals({ items, partly }: { items: MealItem[]; /** There may be more on the plate, so a range would mislead. */ partly: boolean }) {
  const theme = useTheme();
  const t = roundMacros(totalMacros(items));
  const r = kcalRange(items);
  const known = macrosKnown({ kcal: t.kcal, kcalOnly: caloriesOnly(items) });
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
        <View style={{ flexGrow: 1, flexShrink: 0 }}>
          <ThemedText type="small" themeColor="textSecondary">
            Calories
          </ThemedText>
          <ThemedText style={styles.kcal} accessibilityLabel={`About ${t.kcal} calories`}>
            {t.kcal}
          </ThemedText>
        </View>
        {t.kcal > 0 && partly ? (
          <View style={{ alignItems: 'flex-end', flexShrink: 1 }}>
            <ThemedText type="small" themeColor="warning" style={{ fontWeight: 600, textAlign: 'right' }}>
              {countedSoFar(items)} counted
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'right' }}>
              There may be more
            </ThemedText>
          </View>
        ) : t.kcal > 0 && (
          <View style={{ alignItems: 'flex-end', flexShrink: 1 }}>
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
            <ThemedText style={{ fontSize: known.none ? 16 : 20, lineHeight: 24, fontWeight: 700 }}>{known.none ? 'Not known' : `${m.grams} g`}</ThemedText>
          </Card>
        ))}
      </View>
      {!known.all && !known.none && (
        <ThemedText type="small" themeColor="textSecondary">
          {known.text}
        </ThemedText>
      )}
    </View>
  );
}

/** "Only roast turkey", "2 foods". */
export function countedSoFar(items: MealItem[]): string {
  const names = [...new Set(items.map((i) => i.dish ?? i.name))];
  return names.length === 1 ? `Only ${names[0].toLowerCase()}` : `${names.length} foods`;
}

function sourceText(item: MealItem): string {
  switch (item.source) {
    case 'usda':
      return `Nutrition: USDA “${item.usdaName}”`;
    case 'barcode':
      return `Nutrition: Open Food Facts${item.sourceLabel ? ` “${item.sourceLabel}”` : ''}`;
    case 'label':
      return 'Nutrition: from the label you photographed';
    case 'mine':
      return `Nutrition: ${item.sourceLabel ?? 'your own food'}`;
    default:
      return 'Nutrition: AI estimate (no close USDA match)';
  }
}

function Chip({ label, selected, plus, onPress }: { label: string; selected?: boolean; plus?: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={plus ? `Add ${label}` : undefined}
      {...(plus ? null : pressedState(!!selected))}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? theme.text : theme.background, borderColor: selected ? theme.text : theme.border, opacity: pressed ? 0.6 : 1 },
      ]}>
      {plus && <Icon name="plus" color={theme.text} size={14} />}
      <ThemedText type="small" style={{ color: selected ? theme.background : theme.text, fontWeight: 600 }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

function ItemRow({
  item,
  besideOthers,
  onChange,
  onRemove,
}: {
  item: MealItem;
  /** Seen in a photo with other foods, which makes its usual amount smaller. */
  besideOthers: boolean;
  onChange: (next: MealItem[]) => void;
  onRemove: () => void;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const [swapping, setSwapping] = useState(false);
  // While typing we show the raw text; otherwise the current grams, so other controls stay in step.
  const [typing, setTyping] = useState<string | null>(null);
  const food = foodById(item.usdaId);
  const plate = food?.sizes ? { grams: food.sizes.typical / 2 } : null; // quarter plates
  const own = item.portions?.length ? item.portions : null;
  const unit = own ? (own.find((p) => /^1 /.test(p.label)) ?? null) : food ? (plate ?? unitPortion(food) ?? measurePortion(food, 'cup')) : null;
  // Half a unit at a time for anything you'd halve; whole units for small things like wings.
  const step = unit && unit.grams >= 5 ? (own || unit.grams >= 60 ? unit.grams / 2 : unit.grams) : item.grams < 40 ? 5 : 10;
  const kcal = Math.round(itemMacros(item).kcal);
  const m = roundMacros(itemMacros(item));
  const amount = itemAmount(item);
  // Beside the name "Cheeseburger", "1" says as much as "1 cheeseburger" and always fits.
  const [count, ...words] = amount.split(' ');
  const sameWord = words.join(' ').replace(/s$/, '').toLowerCase() === item.name.replace(/s$/, '').toLowerCase();
  const beside = besideOthers ? besideGrams(item.usdaId) : undefined;
  const source = item.note === LAST_TIME ? '' : food && !own ? sizeSource(food, item.grams, beside) : '';
  const unsure = (!!item.guess || item.note === PHOTO_NOTE) && !item.dish && (!!food || !!own);
  const guessed = unchecked(item);
  // Where USDA's servings come from is in the details; a pack's own serving is worth seeing straight away.
  const why = own || item.note === LAST_TIME ? (item.note ?? '') : '';
  const sizes = own ?? (food ? (open ? portionChoices(food) : sizesFor(food, beside)) : []);

  // A new amount is no longer last time's, or the pack's.
  const setGrams = (g: number, confidence = item.confidence) => {
    const grams = Math.max(0, Math.round(g * 10) / 10);
    const note = item.note === LAST_TIME && grams !== item.grams ? undefined : item.note;
    onChange([{ ...item, grams: own ? grams : Math.round(grams), confidence, note }]);
  };
  // Snap to whole steps so "1 medium" stays "1 medium" after going up and down.
  const bump = (dir: 1 | -1) => {
    const n = item.grams / step;
    const next = dir > 0 ? Math.floor(n + 1.01) : Math.ceil(n - 1.01);
    setGrams(Math.max(0, next) * step, item.confidence === 'low' ? 'medium' : item.confidence);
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
          aria-expanded={open}
          onPress={() => setOpen(!open)}
          style={{ flex: 1, gap: 1 }}>
          <ThemedText style={{ fontWeight: 600 }} numberOfLines={open ? undefined : 2}>
            {item.name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {kcal} kcal{(food?.sizes || own) && !item.noWeight && !/\d g\)?$/.test(amount) ? ` · ${Math.round(item.grams)} g` : ''}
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

      {unsure && !open && (
        <View style={{ gap: Spacing.two }}>
          {guessed && (
            <ThemedText type="small" style={{ fontWeight: 600 }}>
              How much was there? This is a usual amount{beside ? ' beside other foods' : ''}, not measured.
            </ThemedText>
          )}
          <View style={styles.chips}>
            {sizes.map((s) => (
              <Chip key={s.label} label={s.label} selected={Math.abs(s.grams - item.grams) < 1} onPress={() => setGrams(s.grams, own ? item.confidence : 'medium')} />
            ))}
          </View>
          {why ? (
            <ThemedText type="small" themeColor="textSecondary">
              {why}
            </ThemedText>
          ) : null}
        </View>
      )}

      {open && (
        <View style={{ gap: Spacing.two + 2 }}>
          {sizes.length > 0 && (
            <View style={styles.chips}>
              {sizes.map((p) => (
                <Chip key={p.label} label={p.label} selected={Math.abs(p.grams - item.grams) < 1} onPress={() => setGrams(p.grams, 'medium')} />
              ))}
            </View>
          )}
          <View style={styles.gramsRow}>
            {!item.noWeight && <TextInput
              value={typing ?? String(item.grams)}
              onFocus={() => setTyping(String(item.grams))}
              onBlur={() => setTyping(null)}
              onChangeText={(t) => {
                setTyping(t);
                const n = parseFloat(t.replace(',', '.'));
                if (Number.isFinite(n)) onChange([{ ...item, grams: Math.max(0, n), confidence: 'high', note: item.note === LAST_TIME ? undefined : item.note }]);
              }}
              keyboardType="number-pad"
              style={[styles.gramsInput, { color: theme.text, borderColor: theme.border }]}
              accessibilityLabel={`${item.name} in grams`}
            />}
            <ThemedText type="small" themeColor="textSecondary" style={{ flex: 1 }}>
              {item.note === CALORIES_ONLY ? '' : `${item.noWeight ? '' : 'grams · '}P ${m.protein} · C ${m.carbs} · F ${m.fat}`}
            </ThemedText>
          </View>
          {item.note ? (
            <ThemedText type="small" themeColor="textSecondary">
              {item.note}
            </ThemedText>
          ) : null}
          <ThemedText type="small" themeColor="textSecondary">
            {source ? `Amount: ${source} ` : ''}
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

/**
 * Other foods the photo seems to show, to add with one tap; 'looking' while that's being worked out.
 * While there is a list, even an empty one, nobody has said whether that was everything.
 */
export type AlsoSeen = 'looking' | { name: string; items: () => MealItem[] }[];

export function MealEditor({
  items,
  onChange,
  suggestions,
  also,
  onNothingElse,
}: {
  items: MealItem[];
  onChange: (items: MealItem[]) => void;
  /** Other foods the photo might show, offered first when adding one. */
  suggestions?: CommonFood[];
  also?: AlsoSeen;
  onNothingElse?: () => void;
}) {
  const theme = useTheme();
  const [adding, setAdding] = useState(false);
  // Stable keys so editing one row doesn't close the others.
  const [keys, setKeys] = useState(() => items.map((_, i) => i));
  const [nextKey, setNextKey] = useState(items.length);

  const line = items.length > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border };

  const replace = (idx: number, next: MealItem[]) => {
    if (next.length > 1) {
      setKeys((k) => [...k.slice(0, idx + 1), ...next.slice(1).map((_, i) => nextKey + i), ...k.slice(idx + 1)]);
      setNextKey((n) => n + next.length);
    }
    onChange([...items.slice(0, idx), ...next, ...items.slice(idx + 1)]);
  };
  const add = (next: MealItem[]) => {
    setKeys((k) => [...k, ...next.map((_, i) => nextKey + i)]);
    setNextKey((n) => n + next.length);
    onChange([...items, ...next]);
  };
  const remove = (idx: number) => {
    setKeys((k) => k.filter((_, i) => i !== idx));
    onChange(items.filter((_, i) => i !== idx));
  };

  const offers = also === 'looking' ? undefined : also;
  const together = shared(items);
  return (
    <>
      {offers && (
        <Card style={{ gap: Spacing.two + 2 }}>
          <ThemedText style={{ fontWeight: 600 }}>{offers.length ? 'Is any of this there too?' : 'Was there anything else?'}</ThemedText>
          <View style={styles.chips}>
            {offers.map((food) => (
              <Chip key={food.name} label={food.name} plus onPress={() => add(food.items())} />
            ))}
            <Chip label="Nothing else" onPress={() => onNothingElse?.()} />
          </View>
        </Card>
      )}
      <MealTotals items={items} partly={!!also} />
      <Card style={{ gap: 0, paddingVertical: Spacing.one }}>
      {items.map((it, i) => (
        <View key={keys[i] ?? `extra-${i}`} style={[styles.item, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }]}>
          <ItemRow item={it} besideOthers={together && it.note === PHOTO_NOTE} onChange={(n) => replace(i, n)} onRemove={() => remove(i)} />
        </View>
      ))}
      {also === 'looking' ? (
        <View style={[styles.item, styles.addRow, line]} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={theme.textSecondary} />
          <ThemedText type="small" themeColor="textSecondary">
            Looking for other foods in the photo…
          </ThemedText>
        </View>
      ) : null}
      <View style={[styles.item, line]}>
        {adding ? (
          <FoodSearch
            autoFocus
            suggestions={suggestions}
            onCancel={() => setAdding(false)}
            onPick={(hit) => {
              add(hit.items());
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
    </>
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
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  gramsRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  gramsInput: { width: 76, height: 40, borderWidth: 1, borderRadius: 10, textAlign: 'center', fontSize: 16, fontWeight: 600 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.four },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 32 },
});
