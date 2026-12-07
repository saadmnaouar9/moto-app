import { useRouter } from 'expo-router';
import { Check, ChevronDown, Plus, Settings2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { PressableScale } from '@/components/ui/PressableScale';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { haptics } from '@/lib/haptics';
import { useFormat } from '@/lib/format';
import type { Motorcycle } from '@/domain/types';
import { MotoPhoto } from '@/features/garage/MotoPhoto';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

/** Title-sized tappable name that opens a sheet to switch between motorcycles (or add / manage). */
export function MotorcycleSwitcher({ motorcycles, selected, onSelect }: { motorcycles: Motorcycle[]; selected: Motorcycle; onSelect: (id: string) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const f = useFormat();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const name = `${selected.brand} ${selected.model}`;
  return (
    <>
      <PressableScale haptic="tap" accessibilityLabel={`${t('dashboard.switcher')}: ${name}`} accessibilityHint={t('dashboard.switcher')} onPress={() => setOpen(true)} hitSlop={8}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}>
        <Text variant="title" numberOfLines={1} style={{ flexShrink: 1 }}>{name}</Text>
        <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: colors.surfaceSunken, alignItems: 'center', justifyContent: 'center' }}>
          <Icon icon={ChevronDown} size={16} tone="textSecondary" strokeWidth={2.2} />
        </View>
      </PressableScale>
      <Sheet visible={open} onClose={() => setOpen(false)} title={t('dashboard.switcher')} closeLabel={t('common.close')}>
        <View style={{ gap: spacing.sm }}>
          {motorcycles.map((m) => {
            const isSel = m.id === selected.id;
            return (
              <PressableScale key={m.id} haptic="none" accessibilityRole="radio" accessibilityState={{ selected: isSel }} accessibilityLabel={`${m.brand} ${m.model}`}
                onPress={() => { haptics.tap(); onSelect(m.id); setOpen(false); }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.sm, borderRadius: radius.md, borderWidth: isSel ? 1.5 : 1, borderColor: isSel ? colors.accent : colors.border, backgroundColor: isSel ? colors.accentSoft : colors.surface }}>
                <MotoPhoto path={m.photoPath} artWidth={40} style={{ width: 64, height: 48, borderRadius: radius.sm }} />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong" numberOfLines={1}>{m.brand} {m.model}</Text>
                  <Text variant="caption" tone="secondary">{f.km(m.currentMileage)}</Text>
                </View>
                {isSel ? <Icon icon={Check} size={20} tone="accent" strokeWidth={2.4} /> : null}
              </PressableScale>
            );
          })}
        </View>
        <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
          <Button label={t('garage.add')} icon={Plus} fullWidth onPress={() => { setOpen(false); router.push('/garage/new'); }} />
          <Button label={t('dashboard.manage')} icon={Settings2} variant="secondary" fullWidth onPress={() => { setOpen(false); router.push('/garage'); }} />
        </View>
      </Sheet>
    </>
  );
}
