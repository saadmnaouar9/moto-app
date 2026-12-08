import { zodResolver } from '@hookform/resolvers/zod';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { FileText, Paperclip, Upload } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { PressableScale } from '@/components/ui/PressableScale';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { RepoError } from '@/data/repository';
import { sniffMime, WARNING_PRESETS } from '@/domain/documents';
import type { DocumentCategory, Motorcycle, MotoDocument } from '@/domain/types';
import { maskDateInput } from '@/lib/input';
import { useSettings } from '@/store/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { pickDocumentFile, type PickedDocument } from './filePicker';
import { formatBytes, MAX_MB, categoryIcon } from './meta';
import { useSaveDocument } from './queries';
import { emptyDocumentForm, formFromDocument, makeDocumentSchema, toDocumentDetails, type DocumentFormValues } from './schema';

interface Props {
  motorcycles: Motorcycle[];
  categories: DocumentCategory[];
  labelOf: (categoryId: string) => string;
  defaultMotorcycleId: string | null;
  existing?: MotoDocument;
  lang: 'fr' | 'en' | 'ar';
}

const isImage = (mime: string | null | undefined) => !!mime && mime.startsWith('image/');

/** Shared by "add" and "edit". The file is validated when picked and again (by its bytes) before it is uploaded. */
export function DocumentForm({ motorcycles, categories, labelOf, defaultMotorcycleId, existing, lang }: Props) {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const save = useSaveDocument();
  const warnDefault = useSettings((s) => s.documentWarningDays);
  const schema = useMemo(() => makeDocumentSchema(), []);
  const [file, setFile] = useState<PickedDocument | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const defaults = useMemo<DocumentFormValues>(() => {
    if (existing) return formFromDocument(existing);
    const first = categories.find((c) => c.key === 'other') ?? categories[0];
    return emptyDocumentForm(first?.id ?? '', defaultMotorcycleId, warnDefault);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { control, handleSubmit, setValue, formState: { isDirty } } = useForm<DocumentFormValues>({ resolver: zodResolver(schema), defaultValues: defaults });
  const reminder = useWatch({ control, name: 'reminderDays' });
  const dirty = isDirty || !!file;
  const err = (m?: string) => (m ? t(m) : undefined);
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/documents'));
  const needsFile = !existing && !file;

  const pick = async () => {
    setPicking(true);
    const res = await pickDocumentFile();
    setPicking(false);
    if (res.status === 'ok') { setFile(res.file); setFileError(null); }
    else if (res.status === 'invalid') setFileError(t(`documents.errors.file_${res.problem === 'size' ? 'too_large' : res.problem === 'empty' ? 'empty' : res.problem === 'mismatch' ? 'mismatch' : 'type'}`, { mb: MAX_MB }));
    else if (res.status === 'error') setFileError(t('documents.errors.pick'));
  };

  const onSubmit = handleSubmit(async (values) => {
    if (needsFile) { setFileError(t('documents.form.validation.fileRequired')); return; }
    try {
      const row = await save.mutateAsync({ existing, details: toDocumentDetails(values), newFile: file });
      toast.success(t(existing ? 'documents.updated' : 'documents.created'));
      if (existing) leave();
      else router.replace({ pathname: '/documents/[id]', params: { id: row.id } });
    } catch (e) {
      const code = e instanceof RepoError ? e.code : 'unknown';
      toast.error(t(`documents.errors.${code}`, { mb: MAX_MB }));
      if (code.startsWith('file_') || code === 'upload_failed') setFileError(t(`documents.errors.${code}`, { mb: MAX_MB }));
    }
  });

  const shownName = file?.name ?? existing?.title ?? '';
  const shownMime = file ? sniffMime(file.bytes.subarray(0, 16)) : existing?.mimeType;
  const shownSize = file ? file.bytes.length : existing?.sizeBytes ?? 0;

  return (
    <Screen
      title={t(existing ? 'documents.form.editTitle' : 'documents.form.newTitle')}
      headerLeft={<View style={{ marginStart: -8, marginBottom: 4 }}><BackButton onPress={() => (dirty ? setConfirmDiscard(true) : leave())} fallback="/documents" /></View>}
    >
      <View style={{ gap: spacing.lg }}>
        <View style={{ gap: spacing.sm }}>
          <Text variant="caption" tone="secondary" style={{ fontFamily: 'Inter_500Medium' }}>{t('documents.form.file')}</Text>
          {file || existing ? (
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }} testID="document-file-card">
              <View style={{ width: 56, height: 56, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceSunken, alignItems: 'center', justifyContent: 'center' }}>
                {file && isImage(shownMime) ? <Image source={{ uri: file.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" accessibilityLabel={t('documents.form.preview')} /> : <Icon icon={shownMime === 'application/pdf' ? FileText : Paperclip} size={24} tone="textSecondary" />}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyStrong" numberOfLines={1}>{shownName}</Text>
                <Text variant="caption" tone="secondary">{[shownMime === 'application/pdf' ? 'PDF' : isImage(shownMime) ? t('documents.form.image') : null, formatBytes(shownSize, lang)].filter(Boolean).join(' · ')}</Text>
                {file ? <Text variant="caption" tone="success">{t('documents.form.fileReady')}</Text> : null}
              </View>
            </Card>
          ) : null}
          <PressableScale accessibilityLabel={file || existing ? t('documents.form.replaceFile') : t('documents.form.pickFile')} haptic="tap" scaleTo={0.985} onPress={() => void pick()} testID="document-pick"
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: radius.md, borderWidth: 1, borderStyle: 'dashed', borderColor: fileError ? colors.danger : colors.borderStrong, backgroundColor: colors.surface }}>
            <Icon icon={Upload} size={18} tone="accent" />
            <Text variant="bodyStrong" tone="accent">{picking ? t('common.loading') : file || existing ? t('documents.form.replaceFile') : t('documents.form.pickFile')}</Text>
          </PressableScale>
          {fileError ? <Text variant="caption" tone="danger" accessibilityRole="alert" testID="document-file-error">{fileError}</Text> : <Text variant="caption" tone="tertiary">{t('documents.form.fileHint', { mb: MAX_MB })}</Text>}
        </View>

        <View style={{ gap: spacing.sm }}>
          <Text variant="caption" tone="secondary" style={{ fontFamily: 'Inter_500Medium' }}>{t('documents.form.category')}</Text>
          <Controller control={control} name="categoryId" render={({ field }) => (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {categories.map((c) => <Chip key={c.id} icon={categoryIcon(c.key)} label={labelOf(c.id)} selected={field.value === c.id} onPress={() => field.onChange(c.id)} />)}
            </View>
          )} />
        </View>

        <Controller control={control} name="title" render={({ field, fieldState }) => (
          <Input label={t('documents.form.title')} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} maxLength={100} autoCapitalize="sentences" error={err(fieldState.error?.message)} />
        )} />

        {motorcycles.length > 0 ? (
          <View style={{ gap: spacing.sm }}>
            <Text variant="caption" tone="secondary" style={{ fontFamily: 'Inter_500Medium' }}>{t('documents.form.motorcycle')}</Text>
            <Controller control={control} name="motorcycleId" render={({ field }) => (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                <Chip label={t('documents.general')} selected={field.value === null} onPress={() => field.onChange(null)} />
                {motorcycles.map((m) => <Chip key={m.id} label={`${m.brand} ${m.model}`} selected={field.value === m.id} onPress={() => field.onChange(m.id)} />)}
              </View>
            )} />
            <Text variant="caption" tone="tertiary">{t('documents.form.hints.general')}</Text>
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <Controller control={control} name="issuedOn" render={({ field, fieldState }) => (
              <Input label={t('documents.form.issuedOn')} value={field.value} onChangeText={(v) => field.onChange(maskDateInput(v))} onBlur={field.onBlur} keyboardType="number-pad" maxLength={10} placeholder={t('documents.form.hints.date')} error={err(fieldState.error?.message)} />
            )} />
          </View>
          <View style={{ flex: 1 }}>
            <Controller control={control} name="expiresOn" render={({ field, fieldState }) => (
              <Input label={t('documents.form.expiresOn')} value={field.value} onChangeText={(v) => field.onChange(maskDateInput(v))} onBlur={field.onBlur} keyboardType="number-pad" maxLength={10} placeholder={t('documents.form.hints.date')} error={err(fieldState.error?.message)} />
            )} />
          </View>
        </View>
        <Text variant="caption" tone="tertiary" style={{ marginTop: -spacing.sm }}>{t('documents.form.hints.expiry')}</Text>

        <View style={{ gap: spacing.sm }}>
          <Text variant="caption" tone="secondary" style={{ fontFamily: 'Inter_500Medium' }}>{t('documents.form.warn')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {WARNING_PRESETS.map((d) => <Chip key={d} label={t('documents.days', { count: d })} selected={reminder === String(d)} onPress={() => setValue('reminderDays', String(d), { shouldDirty: true, shouldValidate: true })} />)}
          </View>
          <Controller control={control} name="reminderDays" render={({ field, fieldState }) => (
            <Input label={t('documents.form.warnCustom')} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} keyboardType="number-pad" maxLength={3} suffix={t('documents.form.daysUnit')} error={err(fieldState.error?.message)} hint={t('documents.form.hints.warn')} />
          )} />
        </View>

        <Controller control={control} name="notes" render={({ field, fieldState }) => (
          <Input label={t('documents.form.notes')} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} multiline numberOfLines={3} textAlignVertical="top" error={err(fieldState.error?.message)} style={{ minHeight: 76, paddingTop: 12 }} />
        )} />
        <Button label={t(existing ? 'documents.form.saveChanges' : 'common.save')} size="lg" fullWidth loading={save.isPending} onPress={() => void onSubmit()} />
      </View>
      <ConfirmDialog visible={confirmDiscard} destructive title={t('garage.discardTitle')} message={t('garage.discardBody')} confirmLabel={t('garage.discard')} cancelLabel={t('garage.keepEditing')}
        onCancel={() => setConfirmDiscard(false)} onConfirm={() => { setConfirmDiscard(false); leave(); }} />
    </Screen>
  );
}
