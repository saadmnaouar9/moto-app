import React from 'react';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { FuelHome } from '@/features/fuel/FuelHome';

/** Dedicated fuel screen (reached from the dashboard); not a tab. */
export default function FuelScreen() {
  return <FuelHome headerLeft={<View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/" /></View>} />;
}
