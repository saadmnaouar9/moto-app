import { useRouter } from 'expo-router';
import { Plus, SearchX, Wrench } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { filterRecords } from '@/domain/maintenance';
import { SERVICE_TYPES, type ServiceType } from '@/domain/types';
import { SERVICE_ICON } from '@/features/maintenance/meta';
import { RecordRow } from '@/features/maintenance/rows';
import { useMaintenanceData } from '@/features/maintenance/useMaintenanceData';
import { spacing } from '@/theme/tokens';

export default function MaintenanceHistory() {
  const { t } = useTranslation();
  const router = useRouter();
  const { moto, view, isLoading, isError, refetch } = useMaintenanceData();
  const [query, setQuery] = useState('');
  const [types, setTypes] = useState<ServiceType[]>([]);
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/maintenance" /></View>;
  const label = (s: ServiceType) => t(`maintenance.types.${s}`);

  const present = useMemo(() => SERVICE_TYPES.filter((s) => view?.records.some((r) => r.serviceType === s)), [view]);
  const results = useMemo(() => (view ? filterRecords(view.records, { query, types }, label) : []), // eslint-disable-next-line react-hooks/exhaustive-deps
    [view, query, types]);

  const title = t('maintenance.history.title');
  if (isLoading || (moto && !view && !isError)) return <Screen title={title} headerLeft={back}><Skeleton height={50} rounded={14} /><View style={{ height: 16 }} /><Skeleton height={220} rounded={14} /></Screen>;
  if (isError) return <Screen title={title} headerLeft={back}><Card><ErrorState title={t('maintenance.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  if (!moto || !view) return <Screen title={title} headerLeft={back}><Card><EmptyState title={t('maintenance.noBikeTitle')} body={t('maintenance.noBikeBody')} /></Card></Screen>;

  const filtering = query.trim() !== '' || types.length > 0;
  const toggle = (s: ServiceType) => setTypes((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));
  const add = () => router.push('/service/new');

  return (
    <Screen title={title} subtitle={`${moto.brand} ${moto.model}`} headerLeft={back} headerRight={<IconButton icon={Plus} label={t('maintenance.add')} tone="accent" onPress={add} />}>
      {view.records.length === 0 ? (
        <Card><EmptyState icon={Wrench} title={t('maintenance.noRecordsTitle')} body={t('maintenance.noRecordsBody')} action={{ label: t('maintenance.add'), icon: Plus, onPress: add }} /></Card>
      ) : (
        <View style={{ gap: spacing.lg }}>
          <Input label={t('maintenance.history.search')} value={query} onChangeText={setQuery} returnKeyType="search" autoCapitalize="none" autoCorrect={false} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }} accessibilityLabel={t('maintenance.history.filter')}>
            <Chip label={t('maintenance.history.all')} selected={types.length === 0} onPress={() => setTypes([])} />
            {present.map((s) => <Chip key={s} label={label(s)} icon={SERVICE_ICON[s]} selected={types.includes(s)} onPress={() => toggle(s)} count={view.records.filter((r) => r.serviceType === s).length} />)}
          </View>
          <Text variant="caption" tone="tertiary" accessibilityRole="text" accessibilityLiveRegion="polite">{t('maintenance.history.results', { count: results.length })}</Text>
          {results.length > 0 ? (
            <Card padded={false}>{results.map((r, i) => <RecordRow key={r.id} record={r} last={i === results.length - 1} onPress={() => router.push({ pathname: '/service/[id]', params: { id: r.id } })} />)}</Card>
          ) : (
            <Card>
              <EmptyState icon={SearchX} title={t('maintenance.history.noResultsTitle')} body={t('maintenance.history.noResultsBody')} />
              {filtering ? <View style={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.lg }}><Button label={t('maintenance.history.clear')} variant="secondary" fullWidth onPress={() => { setQuery(''); setTypes([]); }} /></View> : null}
            </Card>
          )}
        </View>
      )}
    </Screen>
  );
}
