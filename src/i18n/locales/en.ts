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

  auth: {
    welcomeBack: 'Welcome back', loginSubtitle: 'Sign in to get back to your garage.',
    login: 'Sign in', signup: 'Create account', createTitle: 'Create your account',
    createSubtitle: 'A few seconds to take control of your motorcycle.',
    email: 'Email', password: 'Password', confirm: 'Confirm password', name: 'Full name',
    forgot: 'Forgot password?', noAccount: 'No account yet?', haveAccount: 'Already have an account?',
    showPassword: 'Show password', hidePassword: 'Hide password',
    passwordHint: 'At least 8 characters, with a letter and a number.',
    forgotTitle: 'Forgot password', forgotSubtitle: 'Enter your email and we’ll send you a reset link.',
    sendLink: 'Send link', backToLogin: 'Back to sign in',
    resetSent: 'Check your inbox', resetSentBody: 'If an account exists for {{email}}, you’ll receive an email with instructions.',
    verifyTitle: 'Verify your email',
    verifyBody: 'We sent a confirmation link to {{email}}. Open it on this device to activate your account.',
    resend: 'Resend email', resent: 'Email sent again', verifiedContinue: 'I’ve confirmed, sign in',
    notConfigured: 'Supabase isn’t configured. Add your keys to the .env file (see .env.example).',
    demoButton: 'Explore in demo mode', demoHint: 'Local sample data, no server. Available in development builds only.',
    sessionExpired: 'Your session has expired. Sign in again to continue.',
    callbackTitle: 'Verifying…', callbackFail: 'This link is no longer valid. Request a new one.',
    errors: {
      emailRequired: 'Enter your email', emailInvalid: 'Invalid email address', passwordRequired: 'Enter your password',
      passwordShort: 'At least 8 characters', passwordLetter: 'Add at least one letter', passwordDigit: 'Add at least one number',
      passwordMismatch: 'Passwords don’t match', nameShort: 'At least 2 characters', nameLong: '80 characters maximum',
      invalid_credentials: 'Incorrect email or password.', email_not_confirmed: 'Please confirm your email first.',
      user_exists: 'An account already exists with this email.', weak_password: 'Password is too weak.',
      rate_limited: 'Too many attempts. Try again in a few minutes.', network: 'No connection. Check your network.',
      not_configured: 'Supabase isn’t configured (see .env.example).', unknown: 'Something went wrong. Please try again.',
    },
  },
  account: {
    title: 'Account', name: 'Name', email: 'Email', editName: 'Edit name', nameSaved: 'Name updated',
    signOut: 'Sign out', signOutTitle: 'Sign out?', signOutBody: 'You’ll need to sign in again to access your garage.',
    demoBadge: 'Demo mode', demoNotice: 'You’re exploring with sample data. Nothing is saved to a server.',
  },
};
