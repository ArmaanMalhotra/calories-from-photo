/** Search box and results over everyday foods and the full USDA databases. Works offline. */
import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useMyFoods } from '@/hooks/use-my-foods';
import { commonHit, findFoods, type CommonFood, type FoodHit } from '@/lib/foods';
import { findMine, myFoodHit, withUsualAmount } from '@/lib/my-foods';

/** The whole box shows focus instead of the browser's outline around the text. */
const noOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

export function SearchBox({
  value,
  onChangeText,
  placeholder,
  autoFocus,
  voice,
}: {
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
  autoFocus?: boolean;
  /** Adds a microphone. */
  voice?: { on: boolean; toggle: () => void } | null;
}) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.box, { backgroundColor: theme.backgroundElement, borderColor: focused ? theme.text : theme.border }]}>
      <Icon name="search" color={theme.textSecondary} size={20} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.textSecondary}
        accessibilityLabel={placeholder}
        autoFocus={autoFocus}
        autoCorrect={false}
        returnKeyType="search"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.input, noOutline, { color: theme.text }]}
      />
      {voice && (voice.on || !value) ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={voice.on ? 'Stop listening' : 'Say what you ate'}
          onPress={voice.toggle}
          hitSlop={6}
          style={[styles.mic, { backgroundColor: voice.on ? theme.danger : theme.backgroundSelected }]}>
          <Icon name="mic" color={voice.on ? '#fff' : theme.text} size={18} />
        </Pressable>
      ) : value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear" onPress={() => onChangeText('')} hitSlop={12}>
          <Icon name="close" color={theme.textSecondary} size={18} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function FoodRow({ hit, onPress, first }: { hit: FoodHit; onPress: () => void; first?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Add ${hit.name}, ${hit.serving}, ${hit.kcal} calories`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.result,
        !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
        pressed && { opacity: 0.6 },
      ]}>
      <View style={{ flex: 1 }}>
        <ThemedText style={{ fontWeight: 600 }} numberOfLines={2}>
          {hit.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {hit.serving} · {hit.kcal} kcal
        </ThemedText>
      </View>
      <View style={[styles.add, { backgroundColor: theme.background }]}>
        <Icon name="plus" color={theme.text} size={18} />
      </View>
    </Pressable>
  );
}

/** The inline version used when adding or swapping a food inside a meal. */
export function FoodSearch({
  onPick,
  onCancel,
  suggestions = [],
  autoFocus,
}: {
  onPick: (hit: FoodHit) => void;
  onCancel?: () => void;
  suggestions?: CommonFood[];
  autoFocus?: boolean;
}) {
  const [q, setQ] = useState('');
  const { mine, last } = useMyFoods();
  const results = useMemo(() => {
    const own = q.trim() ? findMine(mine, q) : suggestions.length ? [] : mine.slice(0, 6).map(myFoodHit);
    const others = q.trim() ? findFoods(q, 8) : suggestions.slice(0, 6).map(commonHit);
    return [...own, ...others.map((h) => withUsualAmount(h, last))];
  }, [q, suggestions, mine, last]);
  return (
    <View style={{ gap: Spacing.two }}>
      <SearchBox value={q} onChangeText={setQ} placeholder="Search foods" autoFocus={autoFocus} />
      <View>
        {results.map((hit, i) => (
          <FoodRow key={hit.key} hit={hit} first={i === 0} onPress={() => onPick(hit)} />
        ))}
        {q.trim() && !results.length ? (
          <ThemedText type="small" themeColor="textSecondary">
            No matches. Try a simpler name.
          </ThemedText>
        ) : null}
      </View>
      {onCancel && (
        <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={8} style={{ alignSelf: 'flex-start' }}>
          <ThemedText type="smallBold" themeColor="textSecondary">
            Cancel
          </ThemedText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 50, borderRadius: 14, borderWidth: 1, paddingHorizontal: Spacing.three },
  // 16 px or more stops iPhone Safari zooming in when the box is tapped.
  input: { flex: 1, minWidth: 0, fontSize: 17, minHeight: 48 },
  mic: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginRight: -Spacing.two },
  result: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two + 2 },
  add: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
