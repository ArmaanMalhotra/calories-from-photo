import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { Suspense } from 'react';
import { ActivityIndicator, useColorScheme, View } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { Colors } from '@/constants/theme';
import { ProfileProvider, useProfile } from '@/hooks/use-profile';
import { DbProvider } from '@/lib/db-provider';

SplashScreen.preventAutoHideAsync();

/** Headers and page backgrounds in the app's own colours. */
const navTheme = (base: typeof DefaultTheme, c: (typeof Colors)['light' | 'dark']): typeof DefaultTheme => ({
  ...base,
  colors: { ...base.colors, background: c.background, card: c.background, text: c.text, border: c.background, primary: c.text },
});

function Loading() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator />
    </View>
  );
}

function RootStack() {
  const { profile, loaded } = useProfile();
  if (!loaded) return <Loading />;
  const hasProfile = profile != null;

  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal', headerShadowVisible: false }}>
      <Stack.Protected guard={hasProfile}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="food" options={{ title: 'Add food' }} />
        <Stack.Screen name="scan" options={{ title: 'Log a meal' }} />
        <Stack.Screen name="meal/[id]" options={{ presentation: 'modal', title: 'Meal' }} />
        <Stack.Screen name="barcode" options={{ title: 'Scan barcode' }} />
        <Stack.Screen name="label" options={{ title: 'Nutrition label' }} />
      </Stack.Protected>
      <Stack.Screen
        name="onboarding"
        options={{ title: hasProfile ? 'Your goals' : 'Welcome', headerShown: hasProfile }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? navTheme(DarkTheme, Colors.dark) : navTheme(DefaultTheme, Colors.light)}>
      <Suspense fallback={<Loading />}>
        <DbProvider>
          <ProfileProvider>
            <RootStack />
          </ProfileProvider>
        </DbProvider>
      </Suspense>
      <AnimatedSplashOverlay />
    </ThemeProvider>
  );
}
