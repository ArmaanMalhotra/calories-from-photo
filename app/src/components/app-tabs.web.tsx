/**
 * Web version of the bottom tab bar. iPhone uses native tabs (app-tabs.tsx);
 * browsers get this simple bar built with Expo Router's headless tabs. The + sits in the bar, so it never covers anything.
 */
import { TabList, TabSlot, Tabs, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet, useWindowDimensions, type PressableProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { LogButton } from '@/components/log-button';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const TABS = [
  { name: 'index', href: '/', label: 'Today', icon: 'today' },
  { name: 'progress', href: '/progress', label: 'Progress', icon: 'chart' },
  { name: 'settings', href: '/settings', label: 'Settings', icon: 'settings' },
] as const;

// React 19 passes `ref` as a normal prop, so no forwardRef is needed.
function TabButton({ isFocused, label, icon, ...props }: TabTriggerSlotProps & { label: string; icon: IconName }) {
  const theme = useTheme();
  return (
    <Pressable
      {...(props as PressableProps)}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      style={styles.tab}>
      <Icon name={icon} color={isFocused ? theme.text : theme.textSecondary} strokeWidth={isFocused ? 2.4 : 2} size={24} />
      <ThemedText
        type="small"
        style={{ color: isFocused ? theme.text : theme.textSecondary, fontWeight: isFocused ? 700 : 500 }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

export default function AppTabs() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  return (
    <Tabs style={{ flex: 1, backgroundColor: theme.background }}>
      <TabSlot style={{ flex: 1 }} />
      <TabList
        style={[
          styles.bar,
          {
            backgroundColor: theme.background,
            borderTopColor: theme.border,
            paddingBottom: Math.max(insets.bottom, 6),
            // Lines the bar up with the page above it on wide screens.
            paddingHorizontal: Math.max(Spacing.three, (width - MaxContentWidth) / 2 + Spacing.three),
          },
        ]}>
        {TABS.map((t) => (
          <TabTrigger key={t.name} name={t.name} href={t.href} asChild>
            <TabButton label={t.label} icon={t.icon} />
          </TabTrigger>
        ))}
        <LogButton />
      </TabList>
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 6 },
  tab: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 4 },
});
