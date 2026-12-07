import { zodResolver } from '@hookform/resolvers/zod';
import { LogOut, Pencil } from 'lucide-react-native';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { IconButton } from '@/components/ui/IconButton';
import { Input } from '@/components/ui/Input';
import { ListRow } from '@/components/ui/ListRow';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { useAuth } from '@/store/auth';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { AuthError } from './errors';
import { initials } from './initials';
import { displayNameSchema } from './schemas';

export function AccountSection() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { user, mode, signOut, setDisplayName } = useAuth();
  const [editing, setEditing] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { control, handleSubmit, reset, formState: { isSubmitting } } = useForm<{ displayName: string }>({
    resolver: zodResolver(displayNameSchema), values: { displayName: user?.displayName ?? '' },
  });
  if (!user) return null;

  const save = handleSubmit(async ({ displayName }) => {
    try {
      await setDisplayName(displayName);
      setEditing(false);
      toast.success(t('account.nameSaved'));
    } catch (e) {
      toast.error(t(`auth.errors.${e instanceof AuthError ? e.code : 'unknown'}`));
    }
  });

  const doSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } catch {
      toast.error(t('auth.errors.network'));
      setSigningOut(false);
      setConfirmOut(false);
    }
  };

  return (
    <>
      <Card padded={false}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.lg }}>
          <View style={{ width: 56, height: 56, borderRadius: radius.lg, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="heading" tone="accent">{initials(user.displayName, user.email)}</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="heading" numberOfLines={1}>{user.displayName ?? user.email}</Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>{user.email}</Text>
            {mode === 'demo' ? <View style={{ marginTop: 4 }}><Badge label={t('account.demoBadge')} tone="warning" /></View> : null}
          </View>
          <IconButton icon={Pencil} label={t('account.editName')} onPress={() => { reset({ displayName: user.displayName ?? '' }); setEditing(true); }} />
        </View>
        {mode === 'demo' ? (
          <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}>
            <Text variant="caption" tone="tertiary">{t('account.demoNotice')}</Text>
          </View>
        ) : null}
        <ListRow icon={LogOut} title={t('account.signOut')} onPress={() => setConfirmOut(true)} last />
      </Card>

      <Sheet visible={editing} onClose={() => setEditing(false)} title={t('account.editName')} closeLabel={t('common.close')}>
        <View style={{ gap: spacing.lg, paddingBottom: spacing.sm }}>
          <Controller control={control} name="displayName" render={({ field, fieldState }) => (
            <Input label={t('account.name')} value={field.value} onChangeText={field.onChange} autoCapitalize="words" autoFocus returnKeyType="done" onSubmitEditing={() => void save()}
              error={fieldState.error?.message ? t(fieldState.error.message) : undefined} />
          )} />
          <Button label={t('common.save')} size="lg" fullWidth loading={isSubmitting} onPress={() => void save()} />
        </View>
      </Sheet>
      <ConfirmDialog visible={confirmOut} destructive title={t('account.signOutTitle')} message={t('account.signOutBody')}
        confirmLabel={t('account.signOut')} cancelLabel={t('common.cancel')} loading={signingOut}
        onCancel={() => setConfirmOut(false)} onConfirm={() => void doSignOut()} />
    </>
  );
}
