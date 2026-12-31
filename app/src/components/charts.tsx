/**
 * Small single-series charts for the Progress tab (react-native-svg).
 * Design: thin 2px line / rounded-top bars, recessive grid, text in text colours,
 * tap or drag to read an exact value. One series each, so no legend.
 */
import { useState } from 'react';
import { Platform, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { niceTicks } from '@/lib/chart-scale';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const HEIGHT = 160;
const PAD = { top: 16, right: 8, bottom: 22, left: 36 };

/** Chart labels use the system font (browsers otherwise default SVG text to a serif font). */
const FONT = Platform.select({ web: 'system-ui, -apple-system, Helvetica, Arial, sans-serif', default: undefined });

const shortDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

const weekday = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'narrow' });
};

/** Index of the point nearest to a touch x. */
function nearest(xs: number[], x: number) {
  let best = 0;
  for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - x) < Math.abs(xs[best] - x)) best = i;
  return best;
}

function useTouchIndex(xs: number[]) {
  const [selected, setSelected] = useState<number | null>(null);
  const handler = (e: GestureResponderEvent) => {
    if (xs.length) setSelected(nearest(xs, e.nativeEvent.locationX));
  };
  // The selection stays after the finger lifts, so a quick tap is readable.
  return {
    selected,
    responder: {
      onStartShouldSetResponder: () => true,
      onMoveShouldSetResponder: () => true,
      onResponderGrant: handler,
      onResponderMove: handler,
      onResponderTerminationRequest: () => true,
    },
  };
}

export function WeightChart({
  points,
  unit,
  toDisplay,
}: {
  points: { day: string; kg: number }[];
  unit: string;
  toDisplay: (kg: number) => number;
}) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const values = points.map((p) => toDisplay(p.kg));
  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const plotW = Math.max(1, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo)) * plotH;
  const xs = points.map((_, i) => x(i));
  const touch = useTouchIndex(xs);
  const sel = touch.selected ?? points.length - 1;
  const path = values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityLabel={`Weight chart, ${points.length} entries, from ${values[0]?.toFixed(1)} to ${values[
        values.length - 1
      ]?.toFixed(1)} ${unit}.`}>
      <ThemedText type="small" themeColor="textSecondary" style={{ minHeight: 20 }}>
        {points[sel] ? `${shortDay(points[sel].day)}: ${values[sel].toFixed(1)} ${unit}` : ''}
      </ThemedText>
      {width > 0 && (
        <View {...touch.responder}>
          <Svg width={width} height={HEIGHT}>
            {ticks.map((t, i) => (
              <Line key={i} x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={theme.border} strokeWidth={1} />
            ))}
            {ticks.map((t, i) => (
              <SvgText key={`l${i}`} x={PAD.left - 6} y={y(t) + 4} fontSize={11} fontFamily={FONT} fill={theme.textSecondary} textAnchor="end">
                {t}
              </SvgText>
            ))}
            {points.length > 1 && (
              <Path d={path} stroke={theme.chart} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            )}
            {touch.selected != null && (
              <Line x1={xs[sel]} x2={xs[sel]} y1={PAD.top} y2={PAD.top + plotH} stroke={theme.textSecondary} strokeWidth={1} />
            )}
            <Circle cx={xs[sel]} cy={y(values[sel])} r={5} fill={theme.chart} stroke={theme.backgroundElement} strokeWidth={2} />
            <SvgText x={PAD.left} y={HEIGHT - 6} fontSize={11} fontFamily={FONT} fill={theme.textSecondary}>
              {shortDay(points[0].day)}
            </SvgText>
            {points.length > 1 && (
              <SvgText x={width - PAD.right} y={HEIGHT - 6} fontSize={11} fontFamily={FONT} fill={theme.textSecondary} textAnchor="end">
                {shortDay(points[points.length - 1].day)}
              </SvgText>
            )}
          </Svg>
        </View>
      )}
    </View>
  );
}

/** Rounded top corners only, anchored flat on the baseline. */
function barPath(x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h} L${x},${y + rr} Q${x},${y} ${x + rr},${y} L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} L${x + w},${y + h} Z`;
}

export function WeekCaloriesChart({ days, target }: { days: { day: string; kcal: number }[]; target: number | null }) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const max = Math.max((target ?? 1600) * 1.25, ...days.map((d) => d.kcal));
  const plotW = Math.max(1, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const slot = plotW / Math.max(1, days.length);
  const barW = Math.min(28, slot - 8);
  const y = (v: number) => PAD.top + (1 - v / max) * plotH;
  const xs = days.map((_, i) => PAD.left + slot * i + slot / 2);
  const touch = useTouchIndex(xs);
  const sel = touch.selected;
  const logged = days.filter((d) => d.kcal > 0);
  const avg = logged.length ? logged.reduce((a, d) => a + d.kcal, 0) / logged.length : 0;

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityLabel={`Calories for the last ${days.length} days: ${days
        .map((d) => `${shortDay(d.day)} ${Math.round(d.kcal)}`)
        .join(', ')}${target ? `. Target ${Math.round(target)}` : ''}.`}>
      <ThemedText type="small" themeColor="textSecondary" style={{ minHeight: 20 }}>
        {sel != null && days[sel]
          ? `${shortDay(days[sel].day)}: ${Math.round(days[sel].kcal).toLocaleString()} kcal`
          : logged.length
            ? `Average ${Math.round(avg).toLocaleString()} kcal on ${logged.length} logged day${logged.length === 1 ? '' : 's'}`
            : 'Nothing logged this week yet'}
      </ThemedText>
      {width > 0 && (
        <View {...touch.responder}>
          <Svg width={width} height={HEIGHT}>
            <Line x1={PAD.left} x2={width - PAD.right} y1={y(0)} y2={y(0)} stroke={theme.border} strokeWidth={1} />
            {days.map((d, i) => {
              const h = y(0) - y(d.kcal);
              return h > 0 ? (
                <Path
                  key={d.day}
                  d={barPath(xs[i] - barW / 2, y(d.kcal), barW, h, 4)}
                  fill={theme.chart}
                  opacity={sel == null || sel === i ? 1 : 0.45}
                />
              ) : null;
            })}
            {target != null && <Line
              x1={PAD.left}
              x2={width - PAD.right}
              y1={y(target)}
              y2={y(target)}
              stroke={theme.text}
              strokeWidth={1}
              strokeDasharray="4 4"
            />}
            <SvgText x={PAD.left - 6} y={y(target ?? 2000) + 4} fontSize={11} fontFamily={FONT} fill={theme.textSecondary} textAnchor="end">
              {Math.round((target ?? 2000) / 100) / 10}k
            </SvgText>
            <SvgText x={PAD.left - 6} y={y(0) + 4} fontSize={11} fontFamily={FONT} fill={theme.textSecondary} textAnchor="end">
              0
            </SvgText>
            {days.map((d, i) => (
              <SvgText key={`d${d.day}`} x={xs[i]} y={HEIGHT - 6} fontSize={11} fontFamily={FONT} fill={theme.textSecondary} textAnchor="middle">
                {weekday(d.day)}
              </SvgText>
            ))}
          </Svg>
        </View>
      )}
      {target != null && <View style={styles.keyRow}>
        <View style={[styles.dash, { borderColor: theme.text }]} />
        <ThemedText type="small" themeColor="textSecondary">
          Daily target ({Math.round(target).toLocaleString()} kcal)
        </ThemedText>
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  keyRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: Spacing.one },
  dash: { width: 16, borderTopWidth: 1, borderStyle: 'dashed' },
});
