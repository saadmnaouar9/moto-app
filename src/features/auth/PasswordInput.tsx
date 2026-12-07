import { Eye, EyeOff } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/Icon';
import { Input, type InputProps } from '@/components/ui/Input';
import { PressableScale } from '@/components/ui/PressableScale';

export const PasswordInput = React.forwardRef<React.ComponentRef<typeof Input>, Omit<InputProps, 'secureTextEntry' | 'trailing'>>(function PasswordInput(props, ref) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <Input
      ref={ref}
      autoCapitalize="none"
      autoCorrect={false}
      textContentType="password"
      {...props}
      secureTextEntry={!visible}
      trailing={
        <PressableScale hitSlop={10} haptic="tap" accessibilityLabel={visible ? t('auth.hidePassword') : t('auth.showPassword')} onPress={() => setVisible((v) => !v)} style={{ paddingStart: 8 }}>
          <Icon icon={visible ? EyeOff : Eye} size={20} tone="textTertiary" />
        </PressableScale>
      }
    />
  );
});
