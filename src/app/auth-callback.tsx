import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { authService } from '@/features/auth/authService';
import { useAuth } from '@/store/auth';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

/** Landing route for email-verification / password-reset links (motocare://auth-callback?code=…). */
export default function AuthCallback() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams();
  const setUser = useAuth((s) => s.setUser);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const url = (await Linking.getInitialURL()) ?? Linking.createURL('auth-callback', { queryParams: params as Record<string, string> });
        const ok = await authService.handleDeepLink(url);
        if (!alive) return;
        if (!ok) return setFailed(true);
        const user = await authService.getSession();
        if (user) setUser(user);
        router.replace('/');
      } catch {
        if (alive) setFailed(true);
      }
    })();
    return () => { alive = false; };
  }, [params, router, setUser]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xxl }}>
      {failed ? (
        <>
          <Text variant="body" tone="secondary" align="center">{t('auth.callbackFail')}</Text>
          <Button label={t('auth.backToLogin')} onPress={() => router.replace('/login')} />
        </>
      ) : (
        <>
          <ActivityIndicator color={colors.accent} />
          <Text variant="body" tone="secondary">{t('auth.callbackTitle')}</Text>
        </>
      )}
    </View>
  );
}
