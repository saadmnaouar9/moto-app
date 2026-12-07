import { Camera, ImageIcon, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { ListRow } from '@/components/ui/ListRow';
import { PressableScale } from '@/components/ui/PressableScale';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { Icon } from '@/components/ui/Icon';
import { toast } from '@/components/ui/Toast';
import { pickMotorcyclePhoto, type PickSource } from '@/lib/photo';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { MotoPhoto } from './MotoPhoto';

export interface PhotoState { existingPath: string | null; newUri: string | null; removed: boolean }

/** Photo preview + "add / change / remove" sheet. Picking validates, resizes and compresses before it is kept. */
export function PhotoField({ value, onChange }: { value: PhotoState; onChange: (v: PhotoState) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const hasPhoto = !!value.newUri || (!!value.existingPath && !value.removed);

  const pick = async (source: PickSource) => {
    setOpen(false);
    setBusy(true);
    const res = await pickMotorcyclePhoto(source);
    setBusy(false);
    switch (res.status) {
      case 'ok': onChange({ ...value, newUri: res.uri, removed: false }); break;
      case 'denied': toast.error(t('garage.photo.denied')); break;
      case 'invalid': toast.error(t(res.problem === 'size' ? 'garage.photo.tooLarge' : res.problem === 'dimensions' ? 'garage.photo.tooSmall' : 'garage.photo.badType')); break;
      case 'error': toast.error(t('garage.photo.failed')); break;
      default: break; // cancelled
    }
  };

  return (
    <View style={{ gap: spacing.md }}>
      <PressableScale accessibilityLabel={hasPhoto ? t('garage.photo.change') : t('garage.photo.add')} haptic="tap" scaleTo={0.985} onPress={() => setOpen(true)}
        style={{ borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, borderStyle: hasPhoto ? 'solid' : 'dashed' }}>
        <MotoPhoto path={value.removed ? null : value.existingPath} localUri={value.newUri} artWidth={140} style={{ height: 170 }} />
        <View style={{ position: 'absolute', end: 10, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderColor: colors.border }}>
          <Icon icon={Camera} size={15} tone="accent" />
          <Text variant="caption" style={{ fontFamily: 'Inter_600SemiBold' }}>{busy ? t('common.loading') : hasPhoto ? t('garage.photo.change') : t('garage.photo.add')}</Text>
        </View>
      </PressableScale>
      <Sheet visible={open} onClose={() => setOpen(false)} title={hasPhoto ? t('garage.photo.change') : t('garage.photo.add')} closeLabel={t('common.close')}>
        <View style={{ marginHorizontal: -spacing.xl }}>
          <ListRow icon={ImageIcon} title={t('garage.photo.library')} onPress={() => void pick('library')} />
          <ListRow icon={Camera} title={t('garage.photo.camera')} onPress={() => void pick('camera')} last={!hasPhoto} />
          {hasPhoto ? <ListRow icon={Trash2} title={t('garage.photo.remove')} onPress={() => { setOpen(false); onChange({ ...value, newUri: null, removed: true }); }} last /> : null}
        </View>
        <View style={{ height: spacing.sm }} />
        <Button label={t('common.cancel')} variant="secondary" fullWidth onPress={() => setOpen(false)} />
      </Sheet>
    </View>
  );
}
