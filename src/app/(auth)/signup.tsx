import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/Button';
import { Input, type InputRef } from '@/components/ui/Input';
import { Text } from '@/components/ui/Text';
import { AuthShell, FormBanner } from '@/features/auth/AuthShell';
import { PasswordInput } from '@/features/auth/PasswordInput';
import { authService } from '@/features/auth/authService';
import { AuthError } from '@/features/auth/errors';
import { signupSchema, type SignupForm } from '@/features/auth/schemas';
import { env } from '@/lib/env';
import { useAuth } from '@/store/auth';

export default function SignupScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const setUser = useAuth((s) => s.setUser);
  const [formError, setFormError] = useState<string | null>(null);
  const emailRef = useRef<InputRef>(null);
  const pwRef = useRef<InputRef>(null);
  const confirmRef = useRef<InputRef>(null);
  const { control, handleSubmit, formState: { isSubmitting } } = useForm<SignupForm>({
    resolver: zodResolver(signupSchema), defaultValues: { displayName: '', email: '', password: '', confirm: '' },
  });
  const err = (m?: string) => (m ? t(m) : undefined);

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    try {
      const res = await authService.signUp(v.email, v.password, v.displayName);
      if (res.needsVerification) router.replace({ pathname: '/verify-email', params: { email: v.email.trim() } });
      else if (res.user) setUser(res.user);
    } catch (e) {
      setFormError(t(`auth.errors.${e instanceof AuthError ? e.code : 'unknown'}`));
    }
  });

  return (
    <AuthShell
      title={t('auth.createTitle')}
      subtitle={t('auth.createSubtitle')}
      footer={
        <>
          <Text variant="caption" tone="secondary">{t('auth.haveAccount')}</Text>
          <Link href="/login" replace accessibilityRole="link"><Text variant="bodyStrong" tone="accent">{t('auth.login')}</Text></Link>
        </>
      }
    >
      {!env.isSupabaseConfigured ? <FormBanner tone="info" message={t('auth.notConfigured')} /> : null}
      {formError ? <FormBanner tone="danger" message={formError} /> : null}
      <Controller control={control} name="displayName" render={({ field, fieldState }) => (
        <Input label={t('auth.name')} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={err(fieldState.error?.message)}
          autoComplete="name" textContentType="name" autoCapitalize="words" returnKeyType="next" onSubmitEditing={() => emailRef.current?.focus()} />
      )} />
      <Controller control={control} name="email" render={({ field, fieldState }) => (
        <Input ref={emailRef} label={t('auth.email')} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={err(fieldState.error?.message)}
          keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" returnKeyType="next" onSubmitEditing={() => pwRef.current?.focus()} />
      )} />
      <Controller control={control} name="password" render={({ field, fieldState }) => (
        <PasswordInput ref={pwRef} label={t('auth.password')} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={err(fieldState.error?.message)}
          hint={t('auth.passwordHint')} autoComplete="new-password" textContentType="newPassword" returnKeyType="next" onSubmitEditing={() => confirmRef.current?.focus()} />
      )} />
      <Controller control={control} name="confirm" render={({ field, fieldState }) => (
        <PasswordInput ref={confirmRef} label={t('auth.confirm')} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={err(fieldState.error?.message)}
          autoComplete="new-password" returnKeyType="go" onSubmitEditing={() => void onSubmit()} />
      )} />
      <Button label={t('auth.signup')} size="lg" fullWidth loading={isSubmitting} onPress={() => void onSubmit()} />
    </AuthShell>
  );
}
