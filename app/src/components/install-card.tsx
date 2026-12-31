/** Settings: put the app on the Home Screen. Hidden where that isn't possible or is already done. */
import { ThemedText } from '@/components/themed-text';
import { Button, Card, SectionTitle } from '@/components/ui';
import { useInstall } from '@/lib/install';

export function InstallCard() {
  const { way, install } = useInstall();
  if (!way) return null;
  return (
    <>
      <SectionTitle>Keep it handy</SectionTitle>
      <Card>
        {way === 'button' ? (
          <>
            <ThemedText type="small">Install the app to open it from your Home Screen or dock, full screen and without a connection. Your log comes with it.</ThemedText>
            <Button title="Install" variant="secondary" onPress={install} />
          </>
        ) : (
          <>
            <ThemedText type="small">Add the app to your Home Screen: tap the Share button in Safari, then “Add to Home Screen”.</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              On iPhone the Home Screen version keeps its own log. If you’ve logged meals here, save a copy first (above) and load it there.
            </ThemedText>
          </>
        )}
      </Card>
    </>
  );
}
