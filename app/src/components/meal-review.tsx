/** The result screen: photo on top, totals, foods to adjust, and one Save button that's always in reach. */
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { MealEditor, MealTotals, type AlsoSeen } from '@/components/meal-editor';
import { Button } from '@/components/ui';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CommonFood } from '@/lib/foods';
import { roundMacros, totalMacros, type MealItem } from '@/lib/nutrition';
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
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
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
          <MealTotals items={items} />
          <MealEditor items={items} onChange={onItems} suggestions={suggestions} also={also} />
          {below}
        </View>
      </ScrollView>
      <View style={[styles.footer, { backgroundColor: theme.background, borderTopColor: theme.border, paddingBottom: Math.max(insets.bottom, Spacing.three) }]}>
        <Button title={items.length ? `${saveTitle} · ${kcal} kcal` : saveTitle} onPress={onSave} loading={saving} disabled={!items.length} style={styles.save} />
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
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two + 4, paddingHorizontal: Spacing.three },
  save: { width: '100%', maxWidth: MaxContentWidth - 32, alignSelf: 'center' },
});
