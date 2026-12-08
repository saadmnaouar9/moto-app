import { useRouter } from 'expo-router';
import { FolderOpen, Plus, SearchX } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Input } from '@/components/ui/Input';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { filterDocuments, NO_DOCUMENT_FILTERS, WARNING_PRESETS, type DocumentFilters, type DocumentStatus } from '@/domain/documents';
import { useSettings } from '@/store/settings';
import { spacing } from '@/theme/tokens';
import { categoryIcon, STATUS_TONE } from './meta';
import { useOrphanSweep } from './queries';
import { DocumentRow } from './rows';
import { useDocumentsData } from './useDocumentsData';

function Skeletons() {
  return (
    <View style={{ gap: spacing.lg }} accessibilityLabel="loading" testID="documents-skeleton">
      <Card style={{ gap: spacing.md }}><Skeleton width="45%" height={16} /><Skeleton height={44} /></Card>
      <Card style={{ gap: spacing.md }}><Skeleton width="50%" height={16} /><Skeleton height={140} /></Card>
    </View>
  );
}

const STATUSES: DocumentStatus[] = ['expired', 'expiringSoon', 'valid', 'noExpiry'];

/** The document vault: expiry summary, search + filters, and every document (most urgent first). */
export function DocumentsHome() {
  const { t } = useTranslation();
  const router = useRouter();
  const { view, today, moto, motorcycles, nameOf, isLoading, isError, isRefetching, refetch } = useDocumentsData();
  const warnDays = useSettings((s) => s.documentWarningDays);
  const setWarnDays = useSettings((s) => s.setDocumentWarningDays);
  const [filters, setFilters] = useState<DocumentFilters>(NO_DOCUMENT_FILTERS);
  const [scope, setScope] = useState<'all' | 'moto' | 'general'>('all');
  useOrphanSweep(!!view);
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/expenses" /></View>;
  const title = t('documents.title');
  const add = () => router.push('/documents/new');

  const results = useMemo(() => {
    if (!view) return [];
    const scoped = view.documents.filter((d) => (scope === 'moto' && moto ? d.motorcycleId === moto.id : scope === 'general' ? d.motorcycleId === null : true));
    return filterDocuments(scoped, filters, today, view.labelOf);
  }, [view, scope, moto, filters, today]);

  if (isLoading) return <Screen title={title} subtitle="MotoCare" headerLeft={back}><Skeletons /></Screen>;
  if (isError) return <Screen title={title} subtitle="MotoCare" headerLeft={back}><Card><ErrorState title={t('documents.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  if (!view) return <Screen title={title} subtitle="MotoCare" headerLeft={back}><Skeletons /></Screen>;

  const { summary } = view;
  const set = (p: Partial<DocumentFilters>) => setFilters((cur) => ({ ...cur, ...p }));
  const filtering = filters.query.trim() !== '' || filters.categoryId !== 'all' || filters.status !== 'all' || scope !== 'all';
  const reset = () => { setFilters(NO_DOCUMENT_FILTERS); setScope('all'); };
  const section = (i: number, node: React.ReactNode) => <Animated.View key={i} entering={FadeInDown.delay(Math.min(i, 4) * 60).duration(320)}>{node}</Animated.View>;
  const counts: Record<DocumentStatus, number> = { expired: summary.expired.length, expiringSoon: summary.expiringSoon.length, valid: summary.valid, noExpiry: summary.noExpiry };

  return (
    <Screen title={title} subtitle={t('documents.subtitle', { count: summary.total })} headerLeft={back} refreshing={isRefetching} onRefresh={refetch}
      headerRight={<IconButton icon={Plus} label={t('documents.add')} tone="accent" onPress={add} />}>
      <View style={{ gap: spacing.xl }}>
        {summary.total === 0 ? section(0, (
          <Card><EmptyState icon={FolderOpen} title={t('documents.emptyTitle')} body={t('documents.emptyBody')} action={{ label: t('documents.add'), icon: Plus, onPress: add }} /></Card>
        )) : (
          <>
            {section(0, (
              <Card style={{ gap: spacing.md }} testID="documents-summary">
                <Text variant="overline" tone="tertiary">{t('documents.summaryTitle')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  {STATUSES.map((s) => <Badge key={s} tone={STATUS_TONE[s]} label={`${counts[s]} · ${t(`documents.statusPlural.${s}`)}`} />)}
                </View>
                {summary.expired.length + summary.expiringSoon.length === 0 ? <Text variant="caption" tone="secondary">{t('documents.allGood')}</Text> : null}
              </Card>
            ))}
            {section(1, (
              <View style={{ gap: spacing.lg }}>
                <Input label={t('documents.search')} value={filters.query} onChangeText={(query) => set({ query })} returnKeyType="search" autoCapitalize="none" autoCorrect={false} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  <Chip label={t('documents.scope.all')} selected={scope === 'all'} onPress={() => setScope('all')} />
                  {moto && motorcycles.length > 0 ? <Chip label={nameOf(moto.id) ?? ''} selected={scope === 'moto'} onPress={() => setScope('moto')} /> : null}
                  <Chip label={t('documents.general')} selected={scope === 'general'} onPress={() => setScope('general')} />
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }} accessibilityLabel={t('documents.filterCategory')}>
                  <Chip label={t('documents.allCategories')} selected={filters.categoryId === 'all'} onPress={() => set({ categoryId: 'all' })} />
                  {view.categories.map((c) => <Chip key={c.id} icon={categoryIcon(c.key)} label={view.labelOf(c.id)} selected={filters.categoryId === c.id} onPress={() => set({ categoryId: c.id })} />)}
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }} accessibilityLabel={t('documents.filterStatus')}>
                  <Chip label={t('documents.allStatuses')} selected={filters.status === 'all'} onPress={() => set({ status: 'all' })} />
                  {STATUSES.map((s) => <Chip key={s} label={t(`documents.status.${s}`)} selected={filters.status === s} onPress={() => set({ status: s })} count={counts[s]} />)}
                </View>
              </View>
            ))}
            {section(2, (
              <View>
                <Text variant="caption" tone="tertiary" accessibilityLiveRegion="polite" style={{ marginBottom: spacing.sm }} testID="documents-results">{t('documents.results', { count: results.length })}</Text>
                {results.length > 0 ? (
                  <Card padded={false}>
                    {results.map((d, i) => <DocumentRow key={d.id} doc={d} categoryKey={view.categoryOf(d.categoryId)?.key} categoryName={view.labelOf(d.categoryId)} motorcycle={nameOf(d.motorcycleId)} today={today} last={i === results.length - 1}
                      onPress={() => router.push({ pathname: '/documents/[id]', params: { id: d.id } })} />)}
                  </Card>
                ) : (
                  <Card>
                    <EmptyState icon={SearchX} title={t('documents.noResultsTitle')} body={t('documents.noResultsBody')} />
                    {filtering ? <View style={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.lg }}><Button label={t('documents.clear')} variant="secondary" fullWidth onPress={reset} /></View> : null}
                  </Card>
                )}
              </View>
            ))}
          </>
        )}
        {section(3, (
          <View>
            <SectionHeader title={t('documents.settings.title')} />
            <Card style={{ gap: spacing.md }} testID="documents-warning-settings">
              <Text variant="body" tone="secondary">{t('documents.settings.body')}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {WARNING_PRESETS.map((d) => <Chip key={d} label={t('documents.days', { count: d })} selected={warnDays === d} onPress={() => setWarnDays(d)} />)}
              </View>
              <Text variant="caption" tone="tertiary">{t('documents.settings.hint')}</Text>
            </Card>
          </View>
        ))}
        {summary.total > 0 ? <Button label={t('documents.add')} icon={Plus} size="lg" fullWidth onPress={add} /> : null}
      </View>
    </Screen>
  );
}
