/** The result screen: photo on top, totals, foods to adjust, and one Save button that's always in reach. */
import { Image } from 'expo-image';
import { useRef, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { MealEditor, type AlsoSeen } from '@/components/meal-editor';
import { ThemedText } from '@/components/themed-text';
import { Button, Notice } from '@/components/ui';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CommonFood } from '@/lib/foods';
import { mealProblem, roundMacros, totalMacros, type MealItem } from '@/lib/nutrition';
import { pressedState } from '@/lib/pressed';

export function MealReview({
  photoUri,
  photoFit = 'cover',
  name,
  onName,
  items,
  onItems,
  suggestions,
  also,
  onNothingElse,
  wait,
  ask,
  onRealMeal,
  children,
  below,
  saveTitle,
  onSave,
  saving,
  favourite,
  onFavourite,
}: {
  photoUri?: string | null;
  photoFit?: 'cover' | 'contain';
  name: string;
  onName: (name: string) => void;
  items: MealItem[];
  onItems: (items: MealItem[]) => void;
  suggestions?: CommonFood[];
  also?: AlsoSeen;
  /** Says the offers in `also` weren't there. */
  onNothingElse?: () => void;
  /** This is one of our examples: nothing is saved, and this button starts a real one. */
  onRealMeal?: () => void;
  /** Why it can't be saved just yet, in place of the button's words. */
  wait?: string;
  /** A question to answer before it's saved, in place of the button. */
  ask?: { text: string; yes: string; onYes: () => void; no: string; onNo: () => void };
  /** Shown between the name and the totals, e.g. "Is this it?" */
  children?: ReactNode;
  /** Shown under the foods. */
  below?: ReactNode;
  saveTitle: string;
  onSave: () => void;
  saving?: boolean;
  /** Whether the heart beside the name is on: the meal is kept in My foods. */
  favourite?: boolean;
  onFavourite?: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const kcal = roundMacros(totalMacros(items)).kcal;
  const problem = mealProblem(items);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
        {photoUri ? <Image source={{ uri: photoUri }} style={styles.photo} contentFit={photoFit} accessibilityLabel="Your meal photo" /> : null}
        <View style={[styles.sheet, { backgroundColor: theme.background }, photoUri ? styles.overPhoto : null]}>
          <View style={styles.nameRow}>
          <TextInput
            value={name}
            onChangeText={onName}
            placeholder="Meal name"
            placeholderTextColor={theme.textSecondary}
            style={[styles.name, { color: theme.text }]}
            accessibilityLabel="Meal name"
          />
            {onFavourite && items.length > 0 && (
              <Pressable
                accessibilityRole="button"
                {...pressedState(!!favourite)}
                accessibilityLabel={favourite ? 'Remove from My foods' : 'Keep in My foods'}
                onPress={onFavourite}
                hitSlop={10}>
                <Icon name="heart" color={favourite ? theme.danger : theme.textSecondary} filled={favourite} size={26} />
              </Pressable>
            )}
          </View>
          {children}
          <MealEditor items={items} onChange={onItems} suggestions={suggestions} also={also} onNothingElse={onNothingElse} />
          {below}
        </View>
      </ScrollView>
      <View style={[styles.footer, { backgroundColor: theme.background, borderTopColor: theme.border, paddingBottom: Math.max(insets.bottom, Spacing.three) }]}>
        {problem && (
          <View style={styles.save}>
            <Notice tone={problem.stop ? 'danger' : 'warning'}>{problem.text}</Notice>
          </View>
        )}
        {onRealMeal ? (
          <View style={[styles.save, { gap: Spacing.two }]}>
            <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
              This is an example, so it isn’t added to your day.
            </ThemedText>
            <Button title="Log your own meal" onPress={onRealMeal} />
          </View>
        ) : ask && !problem?.stop ? (
          <View style={[styles.save, { gap: Spacing.two }]} accessibilityLiveRegion="polite">
            <ThemedText style={{ fontWeight: 600, textAlign: 'center' }}>{ask.text}</ThemedText>
            <Button title={ask.yes} onPress={ask.onYes} loading={saving} />
            <Button
              title={ask.no}
              variant="secondary"
              onPress={() => {
                ask.onNo();
                // The foods to add are near the top.
                scroll.current?.scrollTo({ y: 0 });
              }}
            />
          </View>
        ) : <Button title={wait ?? (items.length ? `${saveTitle} · ${kcal} kcal` : saveTitle)} onPress={onSave} loading={saving} disabled={!items.length || !!wait || problem?.stop} style={styles.save} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingBottom: Spacing.four },
  photo: { width: '100%', height: 220 },
  sheet: { padding: Spacing.three, gap: Spacing.three },
  overPhoto: { marginTop: -24, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: Spacing.four - 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  name: { flex: 1, fontSize: 24, fontWeight: 700, padding: 0, minWidth: 0 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two + 4, paddingHorizontal: Spacing.three, gap: Spacing.two },
  save: { width: '100%', maxWidth: MaxContentWidth - 32, alignSelf: 'center' },
});
