import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'expo-router';
import { MailCheck } from 'lucide-react-native';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { Text } from '@/components/ui/Text';
import { AuthShell, FormBanner } from '@/features/auth/AuthShell';
import { authService } from '@/features/auth/authService';
import { AuthError } from '@/features/auth/errors';
import { forgotSchema, type ForgotForm } from '@/features/auth/schemas';
import { env } from '@/lib/env';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

export default function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const { control, handleSubmit, formState: { isSubmitting } } = useForm<ForgotForm>({ resolver: zodResolver(forgotSchema), defaultValues: { email: '' } });

  const onSubmit = handleSubmit(async ({ email }) => {
    setFormError(null);
    try {
      await authService.sendPasswordReset(email);
      setSentTo(email.trim());
    } catch (e) {
      setFormError(t(`auth.errors.${e instanceof AuthError ? e.code : 'unknown'}`));
    }
  });

  const back = (
    <Link href="/login" replace accessibilityRole="link"><Text variant="bodyStrong" tone="accent">{t('auth.backToLogin')}</Text></Link>
  );

  if (sentTo) {
    return (
      <AuthShell title={t('auth.resetSent')} subtitle={t('auth.resetSentBody', { email: sentTo })} footer={back}>
        <View style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
          <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: colors.successSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon icon={MailCheck} size={36} tone="success" strokeWidth={1.6} />
          </View>
        </View>
      </AuthShell>
    );
  }
  return (
    <AuthShell title={t('auth.forgotTitle')} subtitle={t('auth.forgotSubtitle')} footer={back}>
      {!env.isSupabaseConfigured ? <FormBanner tone="info" message={t('auth.notConfigured')} /> : null}
      {formError ? <FormBanner tone="danger" message={formError} /> : null}
      <Controller control={control} name="email" render={({ field, fieldState }) => (
        <Input label={t('auth.email')} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message ? t(fieldState.error.message) : undefined}
          keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" returnKeyType="go" onSubmitEditing={() => void onSubmit()} />
      )} />
      <Button label={t('auth.sendLink')} size="lg" fullWidth loading={isSubmitting} onPress={() => void onSubmit()} />
    </AuthShell>
  );
}
