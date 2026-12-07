import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Input, type InputRef } from '@/components/ui/Input';
import { Text } from '@/components/ui/Text';
import { AuthShell, FormBanner } from '@/features/auth/AuthShell';
import { PasswordInput } from '@/features/auth/PasswordInput';
import { authService } from '@/features/auth/authService';
import { AuthError } from '@/features/auth/errors';
import { loginSchema, type LoginForm } from '@/features/auth/schemas';
import { env } from '@/lib/env';
import { useAuth } from '@/store/auth';
import { spacing } from '@/theme/tokens';

export default function LoginScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const setUser = useAuth((s) => s.setUser);
  const enterDemo = useAuth((s) => s.enterDemo);
  const sessionExpired = useAuth((s) => s.sessionExpired);
  const [formError, setFormError] = useState<string | null>(null);
  const passwordRef = useRef<InputRef>(null);
  const { control, handleSubmit, getValues, formState: { isSubmitting } } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setFormError(null);
    try {
      setUser(await authService.signIn(email, password));
    } catch (e) {
      const code = e instanceof AuthError ? e.code : 'unknown';
      if (code === 'email_not_confirmed') {
        router.push({ pathname: '/verify-email', params: { email: getValues('email') } });
        return;
      }
      setFormError(t(`auth.errors.${code}`));
    }
  });

  return (
    <AuthShell
      title={t('auth.welcomeBack')}
      subtitle={t('auth.loginSubtitle')}
      footer={
        <>
          <Text variant="caption" tone="secondary">{t('auth.noAccount')}</Text>
          <Link href="/signup" accessibilityRole="link"><Text variant="bodyStrong" tone="accent">{t('auth.signup')}</Text></Link>
        </>
      }
    >
      {!env.isSupabaseConfigured ? <FormBanner tone="info" message={t('auth.notConfigured')} /> : null}
      {sessionExpired ? <FormBanner tone="info" message={t('auth.sessionExpired')} /> : null}
      {formError ? <FormBanner tone="danger" message={formError} /> : null}
      <Controller control={control} name="email" render={({ field, fieldState }) => (
        <Input label={t('auth.email')} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={fieldState.error ? t(fieldState.error.message ?? '') : undefined}
          keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" returnKeyType="next" onSubmitEditing={() => passwordRef.current?.focus()} />
      )} />
      <Controller control={control} name="password" render={({ field, fieldState }) => (
        <PasswordInput ref={passwordRef} label={t('auth.password')} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={fieldState.error ? t(fieldState.error.message ?? '') : undefined}
          autoComplete="current-password" returnKeyType="go" onSubmitEditing={() => void onSubmit()} />
      )} />
      <View style={{ alignItems: 'flex-end', marginTop: -spacing.xs }}>
        <Link href="/forgot-password" accessibilityRole="link"><Text variant="caption" tone="accent" style={{ fontFamily: 'Inter_600SemiBold' }}>{t('auth.forgot')}</Text></Link>
      </View>
      <Button label={t('auth.login')} size="lg" fullWidth loading={isSubmitting} onPress={() => void onSubmit()} />
      {env.demoAllowed && !env.isSupabaseConfigured ? (
        <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
          <Button label={t('auth.demoButton')} variant="secondary" fullWidth onPress={enterDemo} />
          <Text variant="caption" tone="tertiary" align="center">{t('auth.demoHint')}</Text>
        </View>
      ) : null}
    </AuthShell>
  );
}
