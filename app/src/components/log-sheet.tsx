/** What the + button opens: every way to log a meal, one tap each. */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Alert } from '@/lib/alert';
import { eatenAtFor, getRecentMeals, relogMeal, type MealSummary } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import { setDraft } from '@/lib/draft';
import { pickPhoto } from '@/lib/pick-photo';
import { prepareRecogniser } from '@/lib/recognise';
import { loadAiSettings } from '@/lib/settings';

/** Computers have no rear camera to point at a plate, so they only get "Choose a photo". */
const hasCamera = Platform.OS !== 'web' || (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches);

export function LogSheet({ visible, day, onClose, onLogged }: { visible: boolean; day?: string; onClose: () => void; onLogged: () => void }) {
  const db = useDb();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const wide = useWindowDimensions().width >= 700;
  const [recent, setRecent] = useState<MealSummary[]>([]);
  const params = day ? { day } : {};

  useEffect(() => {
    if (visible) getRecentMeals(db, 4).then(setRecent);
  }, [db, visible]);

  const photo = async (source: 'camera' | 'library') => {
    // Start fetching the recogniser while the person is taking the picture.
    loadAiSettings().then((s) => (s.provider === 'device' ? prepareRecogniser() : undefined));
    const picked = await pickPhoto(source);
    if (!picked) return;
    setDraft({ photo: picked });
    onClose();
    router.push({ pathname: '/scan', params });
  };
  const go = (pathname: '/food' | '/barcode') => {
    onClose();
    router.push({ pathname, params });
  };
  const again = async (m: MealSummary) => {
    try {
      await relogMeal(db, m.id, eatenAtFor(day));
      onClose();
      onLogged();
      router.navigate('/'); // show it, wherever + was pressed
    } catch (e: any) {
      Alert.alert('Couldn’t save', String(e?.message ?? e));
    }
  };

  const tiles: { icon: IconName; label: string; onPress: () => void }[] = [
    ...(hasCamera ? [{ icon: 'camera' as const, label: 'Take a photo', onPress: () => photo('camera') }] : []),
    { icon: 'image', label: hasCamera ? 'Upload a photo' : 'Choose a photo', onPress: () => photo('library') },
    { icon: 'search', label: 'Search or describe', onPress: () => go('/food') },
    { icon: 'barcode', label: 'Barcode or label', onPress: () => go('/barcode') },
  ];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
      <View style={[styles.wrap, wide && { justifyContent: 'center' }, { pointerEvents: 'box-none' }]}>
        <View style={[styles.sheet, wide && { borderRadius: 28 }, { backgroundColor: theme.background, paddingBottom: Math.max(insets.bottom, Spacing.three) + Spacing.two }]}>
          <View style={styles.head}>
            <ThemedText style={{ fontSize: 20, fontWeight: 700 }}>Log a meal</ThemedText>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={12}>
              <Icon name="close" color={theme.textSecondary} />
            </Pressable>
          </View>
          <View style={styles.grid}>
            {tiles.map((t) => (
              <Pressable
                key={t.label}
                accessibilityRole="button"
                onPress={t.onPress}
                style={({ pressed }) => [styles.tile, { backgroundColor: theme.backgroundElement, opacity: pressed ? 0.6 : 1 }]}>
                <Icon name={t.icon} color={theme.text} size={26} />
                <ThemedText type="smallBold" style={{ textAlign: 'center' }}>
                  {t.label}
                </ThemedText>
              </Pressable>
            ))}
          </View>
          {recent.length > 0 && (
            <View>
              <ThemedText type="small" themeColor="textSecondary">
                Log again
              </ThemedText>
              {recent.map((m) => (
                <Pressable
                  key={m.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Log ${m.name} again, ${Math.round(m.kcal)} calories`}
                  onPress={() => again(m)}
                  style={({ pressed }) => [styles.recent, pressed && { opacity: 0.6 }]}>
                  {m.photoUri ? (
                    <Image source={{ uri: m.photoUri }} style={styles.thumb} contentFit="cover" />
                  ) : (
                    <View style={[styles.thumb, styles.center, { backgroundColor: theme.backgroundSelected }]}>
                      <Icon name="repeat" color={theme.textSecondary} size={16} />
                    </View>
                  )}
                  <ThemedText style={{ flex: 1, fontWeight: 600 }} numberOfLines={1}>
                    {m.name}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {Math.round(m.kcal)} kcal
                  </ThemedText>
                  <Icon name="plus" color={theme.text} size={20} />
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.45)' },
  wrap: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 520, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: Spacing.four - 4, gap: Spacing.three },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two + 2 },
  tile: { flexGrow: 1, flexBasis: '45%', minHeight: 96, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: Spacing.two, padding: Spacing.two },
  recent: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 4, minHeight: 48 },
  thumb: { width: 36, height: 36, borderRadius: 10 },
  center: { alignItems: 'center', justifyContent: 'center' },
});
