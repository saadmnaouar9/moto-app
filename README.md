# MotoCare

Premium motorcycle management app — *Your Motorcycle. Your Journey. Your Control.*
React Native (Expo SDK 58) · TypeScript · Expo Router · Supabase · TanStack Query · Zustand · Reanimated.

## Status
Built in phases. See [docs/PROGRESS.md](docs/PROGRESS.md) for what works and what remains.

## Run
```bash
npm install
cp .env.example .env   # fill in Supabase values once your project exists
npx expo start         # press a (Android) / i (iOS, macOS only) / or scan with Expo Go
```

## Quality checks
```bash
npm run typecheck   # tsc --noEmit
npm test            # jest (unit + component tests)
npx expo lint
npm run export:check  # bundles for Android to prove the app compiles
```

## Structure
`src/app` routes · `src/components/ui` design-system primitives · `src/theme` tokens + provider ·
`src/i18n` fr/ar/en · `src/store` Zustand · `src/domain` pure, tested calculations · `src/features` feature modules.
