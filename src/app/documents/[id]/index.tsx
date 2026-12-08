import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ExternalLink, FileText, Pencil, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { RepoError } from '@/data/repository';
import { documentState } from '@/domain/documents';
import { formatBytes } from '@/features/documents/meta';
import { useDeleteDocument, useDocumentUrl } from '@/features/documents/queries';
import { CategoryTile, StatusBadge } from '@/features/documents/rows';
import { useDocumentsData } from '@/features/documents/useDocumentsData';
import { useFormat } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

function Spec({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: '48%', flexGrow: 1, backgroundColor: colors.surfaceSunken, borderRadius: radius.md, padding: spacing.md, gap: 2 }}>
      <Text variant="overline" tone="tertiary">{label}</Text>
      <Text variant="bodyStrong" numberOfLines={2}>{value}</Text>
    </View>
  );
}

/** Image preview from a short-lived signed URL; PDFs open in the system / in-app browser (no in-app PDF renderer). */
function FilePreview({ path, mime, title }: { path: string; mime: string; title: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { url, isLoading, isError, refetch } = useDocumentUrl(path);
  const [failed, setFailed] = useState(false);
  const isPdf = mime === 'application/pdf';
  const open = () => { if (url) void WebBrowser.openBrowserAsync(url); };
  if (isLoading) return <Skeleton height={220} rounded={14} />;
  if (isError || !url) {
    return (
      <Card><ErrorState title={t('documents.detail.fileUnavailableTitle')} body={t('documents.detail.fileUnavailableBody')} retryLabel={t('common.retry')} onRetry={() => void refetch()} /></Card>
    );
  }
  return (
    <View style={{ gap: spacing.md }}>
      {!isPdf && !failed ? (
        <View style={{ height: 260, backgroundColor: colors.surfaceSunken, borderRadius: radius.md, overflow: 'hidden' }}>
          <Image source={{ uri: url }} accessibilityLabel={title} style={{ width: '100%', height: '100%' }} contentFit="contain" transition={200} onError={() => setFailed(true)} testID="document-preview" />
        </View>
      ) : (
        <Card style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl }} testID="document-pdf-card">
          <Icon icon={FileText} size={40} tone="accent" />
          <Text variant="bodyStrong">{isPdf ? t('documents.detail.pdfTitle') : t('documents.detail.previewFailed')}</Text>
          <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{isPdf ? t('documents.detail.pdfBody') : t('documents.detail.previewFailedBody')}</Text>
        </Card>
      )}
      <Button label={t('documents.detail.open')} icon={ExternalLink} variant="secondary" fullWidth onPress={open} />
    </View>
  );
}

export default function DocumentDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const f = useFormat();
  const router = useRouter();
  const { view, today, lang, nameOf, isLoading, isError, refetch } = useDocumentsData();
  const del = useDeleteDocument();
  const [confirm, setConfirm] = useState(false);
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/documents" /></View>;

  if (isLoading || (!view && !isError)) return <Screen title=" " headerLeft={back}><Skeleton height={140} rounded={14} /><View style={{ height: 16 }} /><Skeleton height={220} rounded={14} /></Screen>;
  if (isError || !view) return <Screen title={t('documents.title')} headerLeft={back}><Card><ErrorState title={t('documents.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  const doc = view.documents.find((d) => d.id === id);
  if (!doc) return <Screen title={t('documents.detail.notFoundTitle')} headerLeft={back}><Card><EmptyState title={t('documents.detail.notFoundTitle')} body={t('documents.detail.notFoundBody')} action={{ label: t('documents.title'), onPress: () => router.replace('/documents') }} /></Card></Screen>;

  const state = documentState(doc, today);
  const cat = view.categoryOf(doc.categoryId);
  const dash = '—';
  const edit = () => router.push({ pathname: '/documents/[id]/edit', params: { id: doc.id } });
  const doDelete = async () => {
    try {
      await del.mutateAsync(doc);
      setConfirm(false);
      toast.success(t('documents.deleted'));
      router.replace('/documents');
    } catch (e) {
      setConfirm(false);
      toast.error(t(`documents.errors.${e instanceof RepoError ? e.code : 'unknown'}`));
    }
  };

  return (
    <Screen title={doc.title} subtitle={view.labelOf(doc.categoryId)} headerLeft={back} headerRight={<IconButton icon={Pencil} label={t('documents.detail.edit')} onPress={edit} />}>
      <Card style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <CategoryTile categoryKey={cat?.key} size={48} />
          <View style={{ flex: 1, gap: 4 }}>
            <StatusBadge state={state} />
            <Text variant="caption" tone="secondary">{nameOf(doc.motorcycleId) ?? t('documents.general')}</Text>
          </View>
        </View>
        <Text variant="caption" tone="tertiary" testID="document-status-note">{t(`documents.detail.note.${state.status}`, { date: doc.expiresOn ? f.date(doc.expiresOn) : '', days: doc.reminderDaysBefore })}</Text>
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg }}>
        <Spec label={t('documents.detail.issuedOn')} value={doc.issuedOn ? f.date(doc.issuedOn) : dash} />
        <Spec label={t('documents.detail.expiresOn')} value={doc.expiresOn ? f.date(doc.expiresOn) : t('documents.status.noExpiry')} />
        <Spec label={t('documents.detail.warn')} value={t('documents.days', { count: doc.reminderDaysBefore })} />
        <Spec label={t('documents.detail.file')} value={`${doc.mimeType === 'application/pdf' ? 'PDF' : t('documents.form.image')} · ${formatBytes(doc.sizeBytes, lang)}`} />
      </View>

      {doc.notes ? (
        <>
          <Text variant="heading" style={{ marginTop: spacing.xxl, marginBottom: spacing.md }}>{t('documents.detail.notes')}</Text>
          <Card><Text variant="body" tone="secondary">{doc.notes}</Text></Card>
        </>
      ) : null}

      <Text variant="heading" style={{ marginTop: spacing.xxl, marginBottom: spacing.md }}>{t('documents.detail.preview')}</Text>
      <FilePreview path={doc.filePath} mime={doc.mimeType} title={doc.title} />

      <View style={{ gap: spacing.md, marginTop: spacing.xxl }}>
        <Button label={t('documents.detail.edit')} icon={Pencil} variant="secondary" fullWidth onPress={edit} />
        <Button label={t('documents.detail.delete')} icon={Trash2} variant="danger" fullWidth onPress={() => setConfirm(true)} />
      </View>
      <ConfirmDialog visible={confirm} destructive loading={del.isPending} title={t('documents.detail.deleteTitle')} message={t('documents.detail.deleteBody')} confirmLabel={t('common.delete')} cancelLabel={t('common.cancel')}
        onCancel={() => setConfirm(false)} onConfirm={() => void doDelete()} />
    </Screen>
  );
}
