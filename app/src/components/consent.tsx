import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Screen } from '@/components/ui';
import { PROVIDERS, type ProviderId } from '@/lib/ai/providers';
import { setConsent } from '@/lib/settings';

/** One-time explicit consent before any photo is sent to a third-party AI (App Store guideline 5.1.2(i)). */
export function ConsentScreen({
  provider,
  onAgree,
  onDecline,
}: {
  provider: ProviderId;
  onAgree: () => void;
  onDecline: () => void;
}) {
  const p = PROVIDERS[provider];
  return (
    <Screen edges={['bottom']}>
      <ThemedText type="subtitle" style={{ fontSize: 26, lineHeight: 32 }}>
        Before your first scan
      </ThemedText>
      <Card>
        <ThemedText>
          To read your food, this app sends <ThemedText style={{ fontWeight: 700 }}>the photo</ThemedText> and any note
          you type to <ThemedText style={{ fontWeight: 700 }}>{p.company}</ThemedText> ({p.name}), using your own API
          key.
        </ThemedText>
        <ThemedText>
          Nothing else is sent: not your name, age, weight, goals or food history. Those stay on this phone.
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {p.privacyNote}
        </ThemedText>
      </Card>
      <Button
        title={`I agree — send photos to ${p.company}`}
        onPress={async () => {
          await setConsent(true);
          onAgree();
        }}
      />
      <Button title="Not now" variant="ghost" onPress={onDecline} />
    </Screen>
  );
}

/** Shown when no AI key has been set up yet. */
export function NeedsKeyScreen() {
  return (
    <Screen edges={['bottom']}>
      <Card>
        <ThemedText type="smallBold">One-time setup</ThemedText>
        <ThemedText>
          To read photos, this app uses an AI service with your own key. Google Gemini has a free tier. Takes about two
          minutes.
        </ThemedText>
      </Card>
      <Button
        title="Add an AI key in Settings"
        onPress={() => {
          router.dismissAll();
          router.push('/settings');
        }}
      />
    </Screen>
  );
}
