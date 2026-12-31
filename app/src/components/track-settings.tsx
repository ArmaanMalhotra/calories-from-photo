/** Settings: switches for the optional cards on Today. */
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card, SectionTitle } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useTrack } from '@/hooks/use-track';
import type { Extras } from '@/lib/extras';

function Switch({ label, hint, on, onPress }: { label: string; hint?: string; on: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on }} aria-checked={on} onPress={onPress} style={styles.row}>
      <View style={{ flex: 1 }}>
        <ThemedText style={{ fontWeight: 600 }}>{label}</ThemedText>
        {hint ? (
          <ThemedText type="small" themeColor="textSecondary">
            {hint}
          </ThemedText>
        ) : null}
      </View>
      <View style={[styles.track, { backgroundColor: on ? theme.accent : theme.textSecondary, alignItems: on ? 'flex-end' : 'flex-start' }]}>
        <View style={styles.thumb} />
      </View>
    </Pressable>
  );
}

export function TrackSettings() {
  const { extras, change } = useTrack();
  const t = extras.track;
  const flip = (k: keyof Extras['track']) => () => change((e) => ({ ...e, track: { ...e.track, [k]: !e.track[k] } }));
  return (
    <>
      <SectionTitle>Also show on Today</SectionTitle>
      <Card style={{ gap: Spacing.three }}>
        <Switch label="Fibre, sugar and sodium" on={!!t.more} onPress={flip('more')} />
        <Switch label="Water" on={!!t.water} onPress={flip('water')} />
        <Switch label="Exercise" on={!!t.exercise} onPress={flip('exercise')} />
        {t.exercise && (
          <Switch
            label="Add exercise to calories left"
            hint="Your target already allows for your usual activity, so leave this off unless you did more than usual."
            on={!!t.eatBack}
            onPress={flip('eatBack')}
          />
        )}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 32 },
  track: { width: 48, height: 28, borderRadius: 14, padding: 3, justifyContent: 'center' },
  thumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff' },
});
