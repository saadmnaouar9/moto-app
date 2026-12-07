import { Route } from 'lucide-react-native';
import React from 'react';
import { UpcomingTab } from '@/features/dev/UpcomingTab';

export default function TripsTab() {
  return <UpcomingTab tab="trips" icon={Route} />;
}
