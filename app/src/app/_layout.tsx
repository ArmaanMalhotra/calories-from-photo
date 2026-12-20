import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider } from 'expo-sqlite';
import { Suspense } from 'react';
import { ActivityIndicator, useColorScheme, View } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { ProfileProvider, useProfile } from '@/hooks/use-profile';
import { DB_NAME, migrateDb } from '@/lib/db';

SplashScreen.preventAutoHideAsync();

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
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Protected guard={hasProfile}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="scan" options={{ presentation: 'modal', title: 'Log a meal' }} />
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
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Suspense fallback={<Loading />}>
        <SQLiteProvider databaseName={DB_NAME} onInit={migrateDb} useSuspense>
          <ProfileProvider>
            <RootStack />
          </ProfileProvider>
        </SQLiteProvider>
      </Suspense>
      <AnimatedSplashOverlay />
    </ThemeProvider>
  );
}
