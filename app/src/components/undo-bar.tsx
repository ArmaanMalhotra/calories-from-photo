/** "Deleted Lunch. Undo", just above the tabs for a few seconds. */
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { takeUndo, useUndo } from '@/hooks/use-undo';

export function UndoBar() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const offer = useUndo();
  return (
    <View style={[styles.area, { bottom: insets.bottom + (Platform.OS === 'web' ? 84 : BottomTabInset + Spacing.three), pointerEvents: 'box-none' }]} accessibilityLiveRegion="polite">
      {offer && (
        <View style={[styles.bar, { backgroundColor: theme.text }]}>
          <ThemedText numberOfLines={1} style={{ flex: 1, color: theme.background }}>
            {offer.text}
          </ThemedText>
          <Pressable accessibilityRole="button" onPress={takeUndo} hitSlop={12}>
            <ThemedText style={{ fontWeight: 700, color: theme.background }}>Undo</ThemedText>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  area: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: Spacing.three },
  bar: { width: '100%', maxWidth: MaxContentWidth - 32, flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderRadius: 16, paddingHorizontal: Spacing.three, paddingVertical: 14 },
});
