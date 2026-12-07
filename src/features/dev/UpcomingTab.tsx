import type { LucideIcon } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/layout/Screen';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';

/** Phase-1 tab body: a real, honest empty state until the feature phase lands. No dead buttons. */
export function UpcomingTab({ tab, icon }: { tab: 'home' | 'maintenance' | 'trips' | 'expenses'; icon?: LucideIcon }) {
  const { t } = useTranslation();
  return (
    <Screen title={t(`tabs.${tab}`)} subtitle="MotoCare">
      <Card>
        <EmptyState icon={icon} title={t(`upcoming.${tab}.title`)} body={t(`upcoming.${tab}.body`)} />
      </Card>
    </Screen>
  );
}
