/** Settings: save a copy of the log, bring one back, or open it in a spreadsheet. */
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Notice, SectionTitle } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { mealLogged } from '@/hooks/use-log';
import { useProfile } from '@/hooks/use-profile';
import { Alert } from '@/lib/alert';
import { getExtras, getLogSize, getStorageProblem, getWeights } from '@/lib/db';
import { useDb } from '@/lib/db-provider';
import { canSaveFiles, chooseBackup, saveBackup, saveMealsCsv, saveOtherCsv, saveWeightsCsv } from '@/lib/save-files';

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function BackupCard() {
  const db = useDb();
  const { refresh } = useProfile();
  const [log, setLog] = useState<{ meals: number; weights: number; other: number; last?: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const [size, weights, extras] = await Promise.all([getLogSize(db), getWeights(db), getExtras(db)]);
    setLog({ meals: size.meals, weights: weights.length, other: Object.keys(extras.water).length + extras.exercise.length, last: extras.backup.last });
  }, [db]);
  useFocusEffect(
    useCallback(() => {
      load();
      return () => setResult(null);
    }, [load])
  );

  if (!canSaveFiles || !log) return null;

  const run = (name: string, job: () => Promise<string | void>) => async () => {
    setBusy(name);
    setResult(null);
    try {
      const text = await job();
      if (text) setResult({ ok: true, text });
      await load();
    } catch (e: any) {
      setResult({ ok: false, text: String(e?.message ?? e) });
    } finally {
      setBusy(null);
    }
  };

  const save = run('save', async () => {
    if (await saveBackup(db)) return 'Copy saved. Keep the file somewhere other than this device, such as your cloud drive or email.';
  });
  const bringBack = run('add', async () => {
    const found = await chooseBackup(db);
    if (!found) return;
    const unread = found.skipped ? ` ${count(found.skipped, 'meal')} couldn’t be read.` : '';
    const news = [found.meals && count(found.meals, 'meal'), found.weights && count(found.weights, 'weigh-in'), found.foods && `${count(found.foods, 'food')} of your own`, found.other && count(found.other, 'water or exercise entry', 'water or exercise entries'), found.profile && 'your daily target'].filter(Boolean).join(', ');
    if (!news) return `Everything in that copy is already here.${unread}`;
    const yes = await new Promise<boolean>((resolve) =>
      Alert.alert('Load this copy?', `New in it: ${news}. Nothing you have now is changed or removed.${unread}`, [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Add', onPress: () => resolve(true) },
      ])
    );
    if (!yes) return;
    await found.add();
    await refresh();
    mealLogged();
    if (getStorageProblem(db)) throw new Error('The copy was read, but this browser couldn’t save it. The device may be out of space.');
    return `Added ${news}.`;
  });

  const nothing = !log.meals && !log.weights;
  return (
    <>
      <SectionTitle>Your log</SectionTitle>
      <Card>
        <ThemedText type="small">
          Your log is kept in this browser only. Clearing the browser’s data erases it, and some browsers clear sites you haven’t opened for a
          while, so save a copy now and then.
        </ThemedText>
        <View style={{ flexDirection: 'row', gap: Spacing.two }}>
          <Button title="Save a copy" onPress={save} disabled={nothing || !!busy} loading={busy === 'save'} style={{ flex: 1 }} />
          <Button title="Load a copy" variant="secondary" onPress={bringBack} disabled={!!busy} loading={busy === 'add'} style={{ flex: 1 }} />
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {log.last
            ? `Last copy: ${new Date(log.last).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}. `
            : ''}
          A copy holds your meals, photos, weights and target. Use it to move to another phone or browser too.
        </ThemedText>
        {result && <Notice tone={result.ok ? 'info' : 'danger'}>{result.text}</Notice>}
        {log.meals > 0 && <Button title="Meals as a spreadsheet" variant="ghost" onPress={run('csv', () => saveMealsCsv(db))} disabled={!!busy} />}
        {log.weights > 0 && <Button title="Weight as a spreadsheet" variant="ghost" onPress={run('csv', () => saveWeightsCsv(db))} disabled={!!busy} />}
        {log.other > 0 && <Button title="Water and exercise as a spreadsheet" variant="ghost" onPress={run('csv', () => saveOtherCsv(db))} disabled={!!busy} />}
      </Card>
    </>
  );
}
