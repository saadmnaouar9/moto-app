import { Stack } from 'expo-router';
import React from 'react';
import { useTheme } from '@/theme/ThemeProvider';

export default function MaintenanceLayout() {
  const { colors } = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right' }}>
      <Stack.Screen name="new" options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="[id]/edit" options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="reminders/new" options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="reminders/[id]" options={{ animation: 'slide_from_bottom' }} />
    </Stack>
  );
}
