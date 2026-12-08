import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastHost } from '@/components/ui/Toast';
import { initI18nFromSettings } from '@/i18n';
import { useTracker } from '@/features/trips/tracker';
import { queryClient } from '@/lib/queryClient';
import { installSessionReset } from '@/lib/sessionReset';
import { useAuth } from '@/store/auth';
import { useSettings } from '@/store/settings';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

void SplashScreen.preventAutoHideAsync();

// Dev-only handle so navigation flows can be driven in automated browser tests.
if (__DEV__ && typeof window !== 'undefined') (window as unknown as { __auth: typeof useAuth }).__auth = useAuth;

function ThemedStack() {
  const { colors, isDark } = useTheme();
  const signedIn = useAuth((s) => s.status === 'signedIn');
  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'fade_from_bottom' }}>
        {/* Route guard: signed-in users can never reach auth screens and vice versa. */}
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" options={{ animation: 'none' }} />
          <Stack.Screen name="garage" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="service" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="fuel" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="trip" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="expense" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="documents" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="design-system" options={{ animation: 'slide_from_right' }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Screen name="auth-callback" />
      </Stack>
      <ToastHost />
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  const [hydrated, setHydrated] = useState(useSettings.persist.hasHydrated());
  const authStatus = useAuth((s) => s.status);
  const userId = useAuth((s) => s.user?.id);

  useEffect(() => useSettings.persist.onFinishHydration(() => setHydrated(true)), []);
  useEffect(() => {
    if (hydrated) initI18nFromSettings();
  }, [hydrated]);
  useEffect(() => useAuth.getState().init(), []);
  useEffect(() => installSessionReset(), []);
  // An unfinished GPS trip is only READ back here (state 'recovered'); GPS never starts without the user's explicit action.
  useEffect(() => { if (authStatus === 'signedIn' && userId) void useTracker.getState().restore(); }, [authStatus, userId]);
  const ready = fontsLoaded && hydrated && authStatus !== 'loading';
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <ThemedStack />
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
