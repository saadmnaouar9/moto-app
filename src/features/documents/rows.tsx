import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, View } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { PressableScale } from '@/components/ui/PressableScale';
import { Text } from '@/components/ui/Text';
import { documentState, type DocumentState } from '@/domain/documents';
import type { MotoDocument } from '@/domain/types';
import { useFormat } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { categoryIcon, STATUS_TONE } from './meta';

/** Status as text + tone (never colour-only): valid / expiring soon (with days) / expired (with days) / no expiry. */
export function StatusBadge({ state }: { state: DocumentState }) {
  const { t } = useTranslation();
  const label =
    state.status === 'expiringSoon' ? (state.daysLeft === 0 ? t('documents.status.expiresToday') : t('documents.status.expiringIn', { count: state.daysLeft ?? 0 }))
    : state.status === 'expired' ? t('documents.status.expiredAgo', { count: Math.abs(state.daysLeft ?? 0) })
    : t(`documents.status.${state.status}`);
  return <Badge label={label} tone={STATUS_TONE[state.status]} />;
}

export function CategoryTile({ categoryKey, size = 40 }: { categoryKey: string | undefined; size?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft }}>
      <Icon icon={categoryIcon(categoryKey)} size={Math.round(size * 0.5)} tone="accent" />
    </View>
  );
}

export function DocumentRow({ doc, categoryKey, categoryName, motorcycle, today, onPress, last }: { doc: MotoDocument; categoryKey?: string; categoryName: string; motorcycle: string | null; today: string; onPress: () => void; last?: boolean }) {
  const { t } = useTranslation();
  const f = useFormat();
  const { colors } = useTheme();
  const state = documentState(doc, today);
  return (
    <PressableScale
      accessibilityLabel={`${doc.title}, ${categoryName}`} haptic="tap" scaleTo={0.99} onPress={onPress} testID={`document-row-${doc.id}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border }}
    >
      <CategoryTile categoryKey={categoryKey} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text variant="bodyStrong" numberOfLines={1}>{doc.title}</Text>
        <Text variant="caption" tone="secondary" numberOfLines={1}>{[categoryName, motorcycle ?? t('documents.general')].join(' · ')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
          <StatusBadge state={state} />
          {doc.expiresOn ? <Text variant="caption" tone="tertiary">{t('documents.expiresOn', { date: f.date(doc.expiresOn) })}</Text> : null}
        </View>
      </View>
      <Icon icon={I18nManager.isRTL ? ChevronLeft : ChevronRight} size={16} tone="textTertiary" />
    </PressableScale>
  );
}
