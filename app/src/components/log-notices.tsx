/** What Today has to say about the log itself: it isn't being saved, or it's time to keep a copy. Usually nothing. */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Notice } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { Alert } from '@/lib/alert';
import { getExtras, getImpossibleMeal, getLogSize, getStorageProblem, updateExtras } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import { askLater, shouldSuggestBackup } from '@/lib/extras';
import { canSaveFiles, saveBackup } from '@/lib/save-files';

/** Trouble goes at the top of the page, the reminder further down. `after` changes whenever the log has been read again. */
export function LogNotices({ show, after }: { show: 'trouble' | 'reminder'; after: unknown }) {
  const db = useDb();
  const [state, setState] = useState<{ problem: ReturnType<typeof getStorageProblem>; meals: number; suggest: boolean; wrong: Awaited<ReturnType<typeof getImpossibleMeal>> } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([getExtras(db), getLogSize(db), getImpossibleMeal(db)]).then(([extras, size, wrong]) => {
      if (active) setState({ wrong, problem: getStorageProblem(db), meals: size.meals, suggest: canSaveFiles && shouldSuggestBackup(extras, size) });
    });
    return () => {
      active = false;
    };
  }, [db, after]);

  const save = async () => {
    setSaving(true);
    try {
      if (await saveBackup(db)) setState((s) => s && { ...s, suggest: false });
    } catch (e: any) {
      Alert.alert('Couldn’t save a copy', String(e?.message ?? e));
    } finally {
      setSaving(false);
    }
  };
  const later = async () => {
    setState((s) => s && { ...s, suggest: false });
    await updateExtras(db, (e) => ({ ...e, backup: { ...e.backup, askAfter: askLater() } }));
  };

  if (!state || !!(state.problem || state.wrong) !== (show === 'trouble')) return null;
  if (!state.problem && state.wrong) {
    const { id, name, kcal } = state.wrong;
    return (
      <View style={{ gap: Spacing.two }}>
        <Notice tone="warning">
          “{name}” is saved as {Math.round(kcal).toLocaleString()} calories, which can’t be right. Correct the amount, or delete it.
        </Notice>
        <Button title="Check it" variant="secondary" onPress={() => router.push({ pathname: '/meal/[id]', params: { id: String(id) } })} />
      </View>
    );
  }
  if (state.problem === 'blocked')
    return (
      <Notice tone="warning">
        This browser isn’t letting the app save anything, so your log will be gone when you close this page. That’s common in private windows. Open
        the app in a normal window to keep it.
      </Notice>
    );
  if (state.problem === 'failed')
    return (
      <View style={{ gap: Spacing.two }}>
        <Notice tone="danger">Your last change wasn’t saved. This device may be out of space. Save a copy now so you don’t lose it.</Notice>
        <Button title="Save a copy" onPress={save} loading={saving} />
      </View>
    );
  if (!state.suggest) return null;
  return (
    <Card>
      <ThemedText style={{ fontWeight: 700 }}>Keep a copy of your log</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Your {state.meals} meals live only in this browser, and clearing its data would erase them. A copy takes one tap.
      </ThemedText>
      <View style={{ flexDirection: 'row', gap: Spacing.two }}>
        <Button title="Save a copy" onPress={save} loading={saving} style={{ flex: 1 }} />
        <Button title="Not now" variant="secondary" onPress={later} style={{ flex: 1 }} />
      </View>
    </Card>
  );
}
