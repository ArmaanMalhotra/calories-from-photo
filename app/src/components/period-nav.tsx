/** "‹ 12 Dec – 18 Dec ›": steps through days or weeks, never past today. */
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

export function PeriodNav({ label, unit, onBack, onNext }: { label: string; unit: 'day' | 'week'; onBack: () => void; onNext?: () => void }) {
  return (
    <View style={styles.row}>
      <Arrow name="left" label={`Previous ${unit}`} onPress={onBack} />
      <ThemedText aria-live="polite" style={styles.label}>
        {label}
      </ThemedText>
      <Arrow name="right" label={`Next ${unit}`} onPress={onNext} />
    </View>
  );
}

function Arrow({ name, label, onPress }: { name: 'left' | 'right'; label: string; onPress?: () => void }) {
  const theme = useTheme();
  if (!onPress) return <View style={styles.arrow} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.arrow, { backgroundColor: theme.backgroundSelected, opacity: pressed ? 0.6 : 1 }]}>
      <Icon name={name} color={theme.text} size={18} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontWeight: 700, textAlign: 'center', flex: 1 },
  arrow: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
