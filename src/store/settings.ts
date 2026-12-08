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
  /** Default "warn me N days before expiry" proposed for new documents (each document keeps its own value). */
  documentWarningDays: number;
  setThemePreference: (t: ThemePreference) => void;
  setLanguage: (l: Language) => void;
  setHapticsEnabled: (v: boolean) => void;
  setSelectedMotorcycleId: (id: string | null) => void;
  setDocumentWarningDays: (days: number) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      themePreference: 'system',
      language: 'fr',
      currency: 'MAD',
      hapticsEnabled: true,
      selectedMotorcycleId: null,
      documentWarningDays: 30,
      setThemePreference: (themePreference) => set({ themePreference }),
      setLanguage: (language) => set({ language }),
      setHapticsEnabled: (hapticsEnabled) => set({ hapticsEnabled }),
      setSelectedMotorcycleId: (selectedMotorcycleId) => set({ selectedMotorcycleId }),
      setDocumentWarningDays: (days) => set({ documentWarningDays: Number.isInteger(days) && days >= 0 && days <= 365 ? days : 30 }),
    }),
    { name: 'motocare-settings', storage: createJSONStorage(() => AsyncStorage), version: 1 },
  ),
);
