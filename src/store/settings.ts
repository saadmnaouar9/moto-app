import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ThemePreference = 'system' | 'light' | 'dark';
export type Language = 'fr' | 'ar' | 'en';

export interface SettingsState {
  themePreference: ThemePreference;
  language: Language;
  currency: string;
  hapticsEnabled: boolean;
  selectedMotorcycleId: string | null;
  setThemePreference: (t: ThemePreference) => void;
  setLanguage: (l: Language) => void;
  setHapticsEnabled: (v: boolean) => void;
  setSelectedMotorcycleId: (id: string | null) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      themePreference: 'system',
      language: 'fr',
      currency: 'MAD',
      hapticsEnabled: true,
      selectedMotorcycleId: null,
      setThemePreference: (themePreference) => set({ themePreference }),
      setLanguage: (language) => set({ language }),
      setHapticsEnabled: (hapticsEnabled) => set({ hapticsEnabled }),
      setSelectedMotorcycleId: (selectedMotorcycleId) => set({ selectedMotorcycleId }),
    }),
    { name: 'motocare-settings', storage: createJSONStorage(() => AsyncStorage), version: 1 },
  ),
);
