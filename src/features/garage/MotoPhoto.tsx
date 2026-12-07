import { Image } from 'expo-image';
import React, { useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { BikeArt } from '@/components/ui/BikeArt';
import { useTheme } from '@/theme/ThemeProvider';
import { usePhotoUrl } from './queries';

/** A motorcycle photo from private storage (signed URL), or line-art when there is none / it fails to load. */
export function MotoPhoto({ path, localUri, style, artWidth = 120, label }: { path?: string | null; localUri?: string | null; style?: StyleProp<ViewStyle>; artWidth?: number; label?: string }) {
  const { colors } = useTheme();
  const remote = usePhotoUrl(localUri ? null : path);
  const [failed, setFailed] = useState<string | null>(null);
  const uri = localUri ?? remote;
  const showImage = !!uri && failed !== uri;
  return (
    <View style={[{ backgroundColor: colors.surfaceSunken, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, style]}>
      {showImage ? (
        <Image source={{ uri }} accessibilityLabel={label} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={220} onError={() => setFailed(uri)} />
      ) : (
        <BikeArt width={artWidth} />
      )}
    </View>
  );
}
