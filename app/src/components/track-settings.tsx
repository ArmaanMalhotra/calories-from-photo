/** Settings: switches for the optional cards on Today. */
import { Card, SectionTitle, Switch } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTrack } from '@/hooks/use-track';
import type { Extras } from '@/lib/extras';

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
