import { Link, useLocalSearchParams } from 'expo-router';
import { Mail } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { AuthShell } from '@/features/auth/AuthShell';
import { authService } from '@/features/auth/authService';
import { AuthError } from '@/features/auth/errors';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

const COOLDOWN = 45;

export default function VerifyEmailScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { email = '' } = useLocalSearchParams<{ email?: string }>();
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(COOLDOWN);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const resend = async () => {
    setBusy(true);
    try {
      await authService.resendVerification(email);
      toast.success(t('auth.resent'));
      setCooldown(COOLDOWN);
    } catch (e) {
      toast.error(t(`auth.errors.${e instanceof AuthError ? e.code : 'unknown'}`));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title={t('auth.verifyTitle')}
      subtitle={t('auth.verifyBody', { email })}
      footer={<Link href="/login" replace accessibilityRole="link"><Text variant="bodyStrong" tone="accent">{t('auth.verifiedContinue')}</Text></Link>}
    >
      <View style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
        <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon icon={Mail} size={34} tone="accent" strokeWidth={1.6} />
        </View>
      </View>
      <Button
        label={cooldown > 0 ? `${t('auth.resend')} (${cooldown})` : t('auth.resend')}
        variant="secondary" size="lg" fullWidth loading={busy} disabled={cooldown > 0 || !email} onPress={resend}
      />
    </AuthShell>
  );
}
