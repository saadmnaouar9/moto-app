import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Bike, Layers, Smartphone } from 'lucide-react-native';
import React from 'react';
import { Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/layout/Screen';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import { Segmented } from '@/components/ui/Segmented';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { applyLanguage } from '@/i18n';
import { AccountSection } from '@/features/auth/AccountSection';
import { useSettings, type Language, type ThemePreference } from '@/store/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

export default function ProfileTab() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const s = useSettings();

  const changeLanguage = (l: Language) => {
    s.setLanguage(l);
    if (applyLanguage(l)) toast.info(t('profile.rtlNotice'));
  };

  return (
    <Screen title={t('tabs.profile')} subtitle="MotoCare">
      <AccountSection />
      <Card padded={false} style={{ marginTop: spacing.lg }}>
        <ListRow icon={Bike} title={t('garage.title')} subtitle={t('garage.emptyBody')} onPress={() => router.push('/garage')} last />
      </Card>
      <Text variant="overline" tone="tertiary" style={{ marginTop: spacing.xxl, marginBottom: spacing.sm }}>
        {t('profile.appearance')}
      </Text>
      <Card style={{ gap: spacing.lg }}>
        <View style={{ gap: spacing.sm }}>
          <Text variant="subheading">{t('profile.theme')}</Text>
          <Segmented<ThemePreference>
            value={s.themePreference}
            onChange={s.setThemePreference}
            options={[
              { value: 'system', label: t('profile.themeSystem') },
              { value: 'light', label: t('profile.themeLight') },
              { value: 'dark', label: t('profile.themeDark') },
            ]}
          />
        </View>
        <View style={{ gap: spacing.sm }}>
          <Text variant="subheading">{t('profile.language')}</Text>
          <Segmented<Language>
            value={s.language}
            onChange={changeLanguage}
            options={[
              { value: 'fr', label: 'Français' },
              { value: 'ar', label: 'العربية' },
              { value: 'en', label: 'English' },
            ]}
          />
        </View>
      </Card>

      <Text variant="overline" tone="tertiary" style={{ marginTop: spacing.xxl, marginBottom: spacing.sm }}>
        {t('profile.preferences')}
      </Text>
      <Card padded={false}>
        <ListRow
          icon={Smartphone}
          title={t('profile.haptics')}
          subtitle={t('profile.hapticsHint')}
          last
          trailing={<Switch value={s.hapticsEnabled} onValueChange={s.setHapticsEnabled} trackColor={{ true: colors.accent, false: colors.borderStrong }} thumbColor="#FFFFFF" {...({ activeThumbColor: "#FFFFFF" } as object)} accessibilityLabel={t('profile.haptics')} />}
        />
      </Card>

      {__DEV__ ? (
        <>
          <Text variant="overline" tone="tertiary" style={{ marginTop: spacing.xxl, marginBottom: spacing.sm }}>
            {t('profile.about')}
          </Text>
          <Card padded={false}>
            <ListRow icon={Layers} title={t('profile.designSystem')} subtitle={t('profile.designSystemHint')} onPress={() => router.push('/design-system')} />
            <ListRow title={t('profile.version')} last trailing={<Text tone="secondary">{Constants.expoConfig?.version ?? '1.0.0'}</Text>} />
          </Card>
        </>
      ) : null}
      <Text variant="caption" tone="tertiary" align="center" style={{ marginTop: spacing.xxl }}>
        {t('tagline')}
      </Text>
    </Screen>
  );
}
