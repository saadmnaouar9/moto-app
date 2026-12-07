import { BarChart3 } from 'lucide-react-native';
import React from 'react';
import { UpcomingTab } from '@/features/dev/UpcomingTab';

export default function ExpensesTab() {
  return <UpcomingTab tab="expenses" icon={BarChart3} />;
}
