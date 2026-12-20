/**
 * Web version of the bottom tab bar. iPhone uses native tabs (app-tabs.tsx);
 * browsers get this simple bar built with Expo Router's headless tabs.
 */
import { TabList, TabSlot, Tabs, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet, type PressableProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

const TABS = [
  { name: 'index', href: '/', label: 'Today', icon: '🔥' },
  { name: 'progress', href: '/progress', label: 'Progress', icon: '📈' },
  { name: 'settings', href: '/settings', label: 'Settings', icon: '⚙️' },
] as const;

// React 19 passes `ref` as a normal prop, so no forwardRef is needed.
function TabButton({ isFocused, label, icon, ...props }: TabTriggerSlotProps & { label: string; icon: string }) {
  const theme = useTheme();
  return (
    <Pressable
      {...(props as PressableProps)}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      style={styles.tab}>
      <ThemedText style={[styles.icon, { opacity: isFocused ? 1 : 0.55 }]}>{icon}</ThemedText>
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
  return (
    <Tabs style={{ flex: 1, backgroundColor: theme.background }}>
      <TabSlot style={{ flex: 1 }} />
      <TabList
        style={[
          styles.bar,
          { backgroundColor: theme.background, borderTopColor: theme.border, paddingBottom: Math.max(insets.bottom, 6) },
        ]}>
        {TABS.map((t) => (
          <TabTrigger key={t.name} name={t.name} href={t.href} asChild>
            <TabButton label={t.label} icon={t.icon} />
          </TabTrigger>
        ))}
      </TabList>
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 6 },
  tab: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 4 },
  icon: { fontSize: 20, lineHeight: 24 },
});
