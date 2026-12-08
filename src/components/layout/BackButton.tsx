import { useRouter } from 'expo-router';
import { ArrowLeft, ArrowRight } from 'lucide-react-native';
import React from 'react';
import { I18nManager } from 'react-native';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/ui/IconButton';

/** Back arrow that mirrors in RTL and falls back to Home when there is no history (deep link / refresh). */
export function BackButton({ onPress, fallback = '/' }: { onPress?: () => void; fallback?: '/' | '/garage' | '/maintenance' | '/fuel' | '/fuel/history' | '/trips' | '/trip/history' | '/trip/track' | '/service/history' | '/service/reminders' | '/expenses' | '/expense/history' | '/documents' }) {
  const router = useRouter();
  const { t } = useTranslation();
  return (
    <IconButton
      icon={I18nManager.isRTL ? ArrowRight : ArrowLeft}
      label={t('common.back')}
      tone="plain"
      onPress={onPress ?? (() => (router.canGoBack() ? router.back() : router.replace(fallback)))}
    />
  );
}
