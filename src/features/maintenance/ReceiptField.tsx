import { Image } from 'expo-image';
import { Camera, ImageIcon, Paperclip, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { ListRow } from '@/components/ui/ListRow';
import { PressableScale } from '@/components/ui/PressableScale';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { pickMotorcyclePhoto, type PickSource } from '@/lib/photo';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { useReceiptUrl } from './queries';

export interface ReceiptState { existingPath: string | null; newUri: string | null; removed: boolean }

/** Receipt thumbnail from private storage (or the just-picked local file), shown with a small preview. */
export function ReceiptImage({ path, localUri, height = 160, label }: { path?: string | null; localUri?: string | null; height?: number; label?: string }) {
  const { colors } = useTheme();
  const remote = useReceiptUrl(localUri ? null : path);
  const uri = localUri ?? remote;
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <View style={{ height, backgroundColor: colors.surfaceSunken, borderRadius: radius.md, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      {uri && failed !== uri
        ? <Image source={{ uri }} accessibilityLabel={label} style={{ width: '100%', height: '100%' }} contentFit="contain" transition={200} onError={() => setFailed(uri)} />
        : <Icon icon={Paperclip} size={28} tone="textTertiary" />}
    </View>
  );
}

/** Attach / change / remove a receipt image. Picking validates, resizes and compresses before it is kept (images only). */
export function ReceiptField({ value, onChange }: { value: ReceiptState; onChange: (v: ReceiptState) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const has = !!value.newUri || (!!value.existingPath && !value.removed);

  const pick = async (source: PickSource) => {
    setOpen(false);
    setBusy(true);
    const res = await pickMotorcyclePhoto(source, { crop: false });
    setBusy(false);
    switch (res.status) {
      case 'ok': onChange({ ...value, newUri: res.uri, removed: false }); break;
      case 'denied': toast.error(t('garage.photo.denied')); break;
      case 'invalid': toast.error(t(res.problem === 'size' ? 'garage.photo.tooLarge' : res.problem === 'dimensions' ? 'garage.photo.tooSmall' : 'garage.photo.badType')); break;
      case 'error': toast.error(t('garage.photo.failed')); break;
      default: break;
    }
  };
  const label = has ? t('maintenance.receipt.change') : t('maintenance.receipt.add');
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="caption" tone="secondary" style={{ fontFamily: 'Inter_500Medium' }}>{t('maintenance.form.receipt')}</Text>
      {has ? <ReceiptImage path={value.removed ? null : value.existingPath} localUri={value.newUri} height={150} label={t('maintenance.form.receipt')} /> : null}
      <PressableScale accessibilityLabel={label} haptic="tap" scaleTo={0.985} onPress={() => setOpen(true)}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: radius.md, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong, backgroundColor: colors.surface }}>
        <Icon icon={Camera} size={18} tone="accent" />
        <Text variant="bodyStrong" tone="accent">{busy ? t('common.loading') : label}</Text>
      </PressableScale>
      <Sheet visible={open} onClose={() => setOpen(false)} title={label} closeLabel={t('common.close')}>
        <View style={{ marginHorizontal: -spacing.xl }}>
          <ListRow icon={ImageIcon} title={t('maintenance.receipt.library')} onPress={() => void pick('library')} />
          <ListRow icon={Camera} title={t('maintenance.receipt.camera')} onPress={() => void pick('camera')} last={!has} />
          {has ? <ListRow icon={Trash2} title={t('maintenance.receipt.remove')} onPress={() => { setOpen(false); onChange({ ...value, newUri: null, removed: true }); }} last /> : null}
        </View>
        <View style={{ height: spacing.sm }} />
        <Button label={t('common.cancel')} variant="secondary" fullWidth onPress={() => setOpen(false)} />
      </Sheet>
    </View>
  );
}
