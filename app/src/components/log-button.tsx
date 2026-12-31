/** The round + button and the sheet it opens. */
import { Pressable, StyleSheet } from 'react-native';

import { Icon } from '@/components/icon';
import { LogSheet } from '@/components/log-sheet';
import { closeLog, mealLogged, openLog, useLog } from '@/hooks/use-log';
import { useTheme } from '@/hooks/use-theme';

export function LogButton({ size = 56 }: { size?: number }) {
  const theme = useTheme();
  const { open, day } = useLog();
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Log a meal"
        onPress={openLog}
        style={({ pressed }) => [
          styles.button,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: theme.text, transform: [{ scale: pressed ? 0.94 : 1 }] },
        ]}>
        <Icon name="plus" color={theme.background} size={size / 2} strokeWidth={2.4} />
      </Pressable>
      <LogSheet visible={open} day={day} onClose={closeLog} onLogged={mealLogged} />
    </>
  );
}

const styles = StyleSheet.create({ button: { alignItems: 'center', justifyContent: 'center' } });
