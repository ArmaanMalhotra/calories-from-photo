import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { macrosKnown, type Macros } from '@/lib/nutrition';
import type { Targets } from '@/lib/goals';

/** A ring that fills clockwise. Decorative: the numbers beside it carry the meaning. */
export function Ring({ value, target, color, size, stroke, children }: { value: number; target: number; color: string; size: number; stroke: number; children?: ReactNode }) {
  const theme = useTheme();
  const r = (size - stroke) / 2;
  const around = 2 * Math.PI * r;
  const fraction = target > 0 ? Math.max(0, Math.min(value / target, 1)) : 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} aria-hidden>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={theme.backgroundSelected} strokeWidth={stroke} fill="none" />
        {fraction > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${around} ${around}`}
            strokeDashoffset={around * (1 - fraction)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      {children}
    </View>
  );
}

/** The day at a glance. Without goals it counts up; with goals it counts down. */
export function DaySummary({ totals, range, targets, compact, today = true, exercise = 0, partly = 0 }: { /** Meals whose photo may show more than was counted, so no range would be right. */ partly?: number; compact?: boolean; /** False for other days. */ today?: boolean; /** Calories to add to the target. */ exercise?: number; totals: Macros & { kcalOnly: number }; range: { low: number; high: number } | null; targets: Targets | null }) {
  const theme = useTheme();
  const small = useWindowDimensions().width < 360;
  const goal = targets ? targets.kcal + exercise : 0;
  const left = targets ? Math.round(goal - totals.kcal) : 0;
  const over = left < 0;
  const known = macrosKnown(totals);
  const likely = partly ? `There may be more on ${partly === 1 ? 'one plate' : `${partly} plates`}` : range ? `Likely ${range.low}–${range.high}` : '';
  const macros = [
    { key: 'protein', label: 'Protein', color: theme.protein },
    { key: 'carbs', label: 'Carbs', color: theme.carbs },
    { key: 'fat', label: 'Fat', color: theme.fat },
  ] as const;

  return (
    <View style={{ gap: Spacing.two + 2 }}>
      <Card style={styles.hero}>
        <View style={{ flex: 1 }}>
          <ThemedText style={[styles.big, small && { fontSize: 42, lineHeight: 48 }]}>{Math.abs(targets ? left : Math.round(totals.kcal))}</ThemedText>
          <ThemedText style={{ fontWeight: 600 }}>{targets ? (over ? 'calories over' : 'calories left') : today ? 'calories today' : 'calories'}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {targets ? `${Math.round(totals.kcal)} of ${targets.kcal}${exercise ? ` + ${exercise}` : ''} eaten${likely ? `\n${likely}` : ''}` : likely ? likely : today ? 'Nothing logged yet' : 'Nothing logged'}
          </ThemedText>
        </View>
        {targets ? (
          <Ring value={totals.kcal} target={goal} color={over ? theme.danger : theme.accent} size={small ? 92 : 112} stroke={small ? 9 : 11}>
            <Icon name="flame" color={theme.text} size={30} />
          </Ring>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel="Set a daily target" onPress={() => router.push('/onboarding')} style={({ pressed }) => [styles.setGoal, small && { width: 88, height: 88 }, { borderColor: theme.textSecondary }, pressed && { opacity: 0.6 }]}>
            <ThemedText style={{ fontWeight: 700, textAlign: 'center' }}>Set a{'\n'}target</ThemedText>
          </Pressable>
        )}
      </Card>
      {/* Nothing eaten and nothing to aim for: three empty rings would say nothing. */}
      {!compact && (targets || totals.kcal > 0) && <View style={{ flexDirection: 'row', gap: Spacing.two + 2 }}>
        {macros.map((m) => {
          const eaten = Math.round(totals[m.key]);
          // Without a target, the ring shows each macro's share of the calories.
          const share = m.key === 'fat' ? eaten * 9 : eaten * 4;
          const rest = targets ? targets[m.key] - eaten : 0;
          return (
            <Card key={m.key} style={styles.macro}>
              <ThemedText style={styles.grams}>
                {known.none ? '–' : targets ? Math.abs(rest) : eaten}
                {!known.none && <ThemedText style={{ fontSize: 15, fontWeight: 600 }}> g</ThemedText>}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {m.label}
                {known.none ? ' not known' : targets ? (rest < 0 ? ' over' : ' left') : ''}
              </ThemedText>
              <View style={{ alignItems: 'center', marginTop: Spacing.two }}>
                <Ring value={targets ? eaten : share} target={targets?.[m.key] ?? totals.kcal} color={m.color} size={56} stroke={6}>
                  <View style={[styles.dot, { backgroundColor: m.color }]} />
                </Ring>
              </View>
            </Card>
          );
        })}
      </View>}
      {!compact && !known.all && !known.none && (
        <ThemedText type="small" themeColor="textSecondary">
          {known.text}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.four - 4 },
  big: { fontSize: 52, lineHeight: 58, fontWeight: 800, letterSpacing: -1.5, fontVariant: ['tabular-nums'] },
  setGoal: { width: 104, height: 104, borderRadius: 52, borderWidth: 2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  macro: { flex: 1, padding: Spacing.two + 4, gap: 0 },
  grams: { fontSize: 22, lineHeight: 28, fontWeight: 700, fontVariant: ['tabular-nums'] },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
