import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { DocumentForm } from '@/features/documents/DocumentForm';
import { useDocumentsData } from '@/features/documents/useDocumentsData';

export default function NewDocumentScreen() {
  const { t } = useTranslation();
  const { view, moto, motorcycles, lang, isLoading, isError, refetch } = useDocumentsData();
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/documents" /></View>;
  if (isLoading || (!view && !isError)) return <Screen title=" " headerLeft={back}><Skeleton height={80} rounded={14} /><View style={{ height: 16 }} /><Skeleton height={260} rounded={14} /></Screen>;
  if (isError || !view) return <Screen title={t('documents.title')} headerLeft={back}><Card><ErrorState title={t('documents.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  return <DocumentForm motorcycles={motorcycles} categories={view.categories} labelOf={view.labelOf} defaultMotorcycleId={moto?.id ?? null} lang={lang} />;
}
