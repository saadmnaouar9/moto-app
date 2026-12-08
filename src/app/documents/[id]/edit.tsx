import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { DocumentForm } from '@/features/documents/DocumentForm';
import { useDocumentsData } from '@/features/documents/useDocumentsData';

export default function EditDocumentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const { view, moto, motorcycles, lang, isLoading, isError, refetch } = useDocumentsData();
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/documents" /></View>;
  if (isLoading || (!view && !isError)) return <Screen title=" " headerLeft={back}><Skeleton height={260} rounded={14} /></Screen>;
  if (isError || !view) return <Screen title={t('documents.title')} headerLeft={back}><Card><ErrorState title={t('documents.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  const doc = view.documents.find((d) => d.id === id);
  if (!doc) return <Screen title={t('documents.detail.notFoundTitle')} headerLeft={back}><Card><EmptyState title={t('documents.detail.notFoundTitle')} body={t('documents.detail.notFoundBody')} action={{ label: t('documents.title'), onPress: () => router.replace('/documents') }} /></Card></Screen>;
  return <DocumentForm key={doc.id} motorcycles={motorcycles} categories={view.categories} labelOf={view.labelOf} defaultMotorcycleId={moto?.id ?? null} existing={doc} lang={lang} />;
}
