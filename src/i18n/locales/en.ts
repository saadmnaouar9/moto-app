import type { fr } from './fr';
type Deep<T> = { -readonly [K in keyof T]: T[K] extends string ? string : Deep<T[K]> };
export const en: Deep<typeof fr> = {
  tabs: { home: 'Home', maintenance: 'Service', trips: 'Trips', expenses: 'Expenses', profile: 'Profile' },
  common: {
    cancel: 'Cancel', save: 'Save', delete: 'Delete', edit: 'Edit', retry: 'Retry',
    close: 'Close', confirm: 'Confirm', loading: 'Loading…', search: 'Search', done: 'Done',
    km: 'km', liters: 'L', consumption: 'L/100 km',
  },
  tagline: 'Your Motorcycle. Your Journey. Your Control.',
  states: {
    errorTitle: 'Something went wrong',
    errorBody: 'We couldn’t load your data. Check your connection and try again.',
    offlineTitle: 'You’re offline',
    offlineBody: 'Data already loaded stays available. Changes need a connection.',
  },
  upcoming: {
    maintenance: { title: 'Maintenance log', body: 'Oil changes, brakes, tyres and reminders arrive in an upcoming phase.' },
    trips: { title: 'Your trips', body: 'Trip history, destinations and optional GPS tracking are coming soon.' },
    expenses: { title: 'Your expenses', body: 'Monthly charts, category breakdown and history are coming soon.' },
    home: { title: 'Your garage is empty', body: 'Your motorcycle dashboard will appear here once you add a vehicle.' },
  },
  profile: {
    appearance: 'Appearance', theme: 'Theme', themeSystem: 'System', themeLight: 'Light', themeDark: 'Dark',
    language: 'Language', preferences: 'Preferences', haptics: 'Haptic feedback',
    hapticsHint: 'Light vibrations on interactions', about: 'About', version: 'Version',
    designSystem: 'Design system', designSystemHint: 'Component preview (development)',
    rtlNotice: 'Reading direction changes apply after the app restarts.',
  },
};
