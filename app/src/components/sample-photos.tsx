/** Example photos for someone without a meal in front of them. Only where photos are recognised on the device. */
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { Alert } from '@/lib/alert';
import { setDraft } from '@/lib/draft';
import { prepareImage } from '@/lib/image';
import { canRecognise, prepareRecogniser } from '@/lib/recognise';

const SAMPLES = [
  { file: 'cheeseburger.jpg', label: 'cheeseburger' },
  { file: 'thanksgiving.jpg', label: 'Thanksgiving plate' },
  { file: 'pad-thai.jpg', label: 'pad thai' },
];

export function SamplePhotos() {
  if (!canRecognise) return null;
  const base = (Constants.expoConfig?.experiments as { baseUrl?: string } | undefined)?.baseUrl ?? '';
  const open = async (uri: string) => {
    prepareRecogniser();
    try {
      setDraft({ photo: await prepareImage(uri), example: true });
      router.push('/scan');
    } catch {
      Alert.alert('Couldn’t load that example', 'Check your connection and try again.');
    }
  };
  return (
    <View style={{ gap: Spacing.two }}>
      <ThemedText type="small" themeColor="textSecondary">
        No meal in front of you? Try an example:
      </ThemedText>
      <View style={styles.row}>
        {SAMPLES.map((s) => {
          const uri = `${base}/samples/${s.file}`;
          return (
            <Pressable key={s.file} accessibilityRole="button" accessibilityLabel={`Try the ${s.label} photo`} onPress={() => open(uri)} style={({ pressed }) => [styles.photo, pressed && { opacity: 0.6 }]}>
              <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.two },
  photo: { flex: 1, aspectRatio: 1.3, borderRadius: 14, overflow: 'hidden' },
});
