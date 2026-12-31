/** Seven days across the top: tap one to see or log it. Days with food logged are ringed. */
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { addDays, dayKey } from '@/lib/dates';
import { pressedState } from '@/lib/pressed';

const asDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

export function WeekStrip({ selected, logged, onSelect }: { selected: string; logged: Set<string>; onSelect: (day: string) => void }) {
  const theme = useTheme();
  const today = dayKey();
  // Weeks count back from today, so today is always at the right-hand end of the latest one.
  const back = Math.floor(Math.round((asDate(today).getTime() - asDate(selected).getTime()) / 86400000) / 7);
  const end = addDays(today, -7 * back);
  const days = Array.from({ length: 7 }, (_, i) => addDays(end, i - 6));

  return (
    <View style={styles.row}>
      <Arrow name="left" label="Previous week" onPress={() => onSelect(addDays(selected, -7))} />
      {days.map((day) => {
        const on = day === selected;
        const date = asDate(day);
        return (
          <Pressable
            key={day}
            accessibilityRole="button"
            {...pressedState(on)}
            accessibilityLabel={`${day === today ? 'Today, ' : ''}${date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}${logged.has(day) ? ', logged' : ''}`}
            onPress={() => onSelect(day)}
            style={styles.day}>
            <ThemedText type="small" style={{ fontSize: 12, color: on ? theme.text : theme.textSecondary, fontWeight: on ? 700 : 500 }}>
              {date.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 3)}
            </ThemedText>
            <View
              style={[
                styles.circle,
                { borderColor: logged.has(day) ? theme.accent : theme.border, borderStyle: logged.has(day) || on ? 'solid' : 'dashed' },
                on && { backgroundColor: theme.text, borderColor: logged.has(day) ? theme.accent : theme.text },
              ]}>
              <ThemedText type="small" style={{ color: on ? theme.background : theme.text, fontWeight: 700 }}>
                {date.getDate()}
              </ThemedText>
            </View>
          </Pressable>
        );
      })}
      <Arrow name="right" label="Next week" hidden={back === 0} onPress={() => onSelect(addDays(selected, 7) > today ? today : addDays(selected, 7))} />
    </View>
  );
}

function Arrow({ name, label, onPress, hidden }: { name: 'left' | 'right'; label: string; onPress: () => void; hidden?: boolean }) {
  const theme = useTheme();
  if (hidden) return <View style={styles.arrow} />;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={{ top: 14, bottom: 14, left: 10, right: 2 }} style={styles.arrow}>
      <Icon name={name} color={theme.textSecondary} size={16} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  day: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 4 },
  circle: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  arrow: { width: 16, alignItems: 'center' },
});
