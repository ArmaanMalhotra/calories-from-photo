import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Big ring showing calories eaten vs. the daily target. */
export function CalorieRing({ eaten, target, size = 200 }: { eaten: number; target: number; size?: number }) {
  const theme = useTheme();
  const stroke = 16;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const fraction = target > 0 ? Math.min(eaten / target, 1) : 0;
  const over = eaten > target;
  const remaining = Math.round(target - eaten);

  return (
    <View
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessible
      accessibilityLabel={`${Math.round(eaten)} of ${Math.round(target)} calories eaten. ${
        over ? `${-remaining} over` : `${remaining} left`
      }.`}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={theme.backgroundSelected} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={over ? theme.danger : theme.accent}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={circumference * (1 - fraction)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <ThemedText style={{ fontSize: 40, lineHeight: 46, fontWeight: 700 }}>{Math.abs(remaining)}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {over ? 'kcal over' : 'kcal left'}
      </ThemedText>
    </View>
  );
}

export function MacroBar({
  label,
  value,
  target,
  color,
}: {
  label: string;
  value: number;
  target: number;
  color: string;
}) {
  const theme = useTheme();
  const fraction = target > 0 ? Math.min(value / target, 1) : 0;
  return (
    <View style={{ flex: 1, gap: Spacing.one }} accessible accessibilityLabel={`${label}: ${Math.round(value)} of ${Math.round(target)} grams`}>
      <ThemedText type="smallBold">{label}</ThemedText>
      <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
        <View style={[styles.fill, { width: `${fraction * 100}%`, backgroundColor: color }]} />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {Math.round(value)} / {Math.round(target)} g
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
});
