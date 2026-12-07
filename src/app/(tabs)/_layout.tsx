import { Tabs } from 'expo-router/js-tabs';
import React from 'react';
import { TabBar } from '@/components/layout/TabBar';

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, animation: 'fade' }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="maintenance" />
      <Tabs.Screen name="trips" />
      <Tabs.Screen name="expenses" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
