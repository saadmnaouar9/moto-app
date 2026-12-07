import { Wrench } from 'lucide-react-native';
import React from 'react';
import { UpcomingTab } from '@/features/dev/UpcomingTab';

export default function MaintenanceTab() {
  return <UpcomingTab tab="maintenance" icon={Wrench} />;
}
