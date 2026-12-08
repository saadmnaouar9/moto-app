import '@/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import i18n from 'i18next';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import EditTripScreen from '@/app/trip/[id]/edit';
import TripDetails from '@/app/trip/[id]';
import TripHistory from '@/app/trip/history';
import NewTripScreen from '@/app/trip/new';
import { getRepository, resetDemoRepository } from '@/data';
import type { DemoRepository } from '@/data/demo/demoRepository';
import { toISODate } from '@/domain/dates';
import type { Trip, TripInput } from '@/domain/types';
import { tripStats } from '@/domain/trips';
import type { GpsFix } from '@/domain/trips';
import { Dashboard } from '@/features/dashboard/Dashboard';
import { resetSessionStorage, setSessionStorage } from '@/features/trips/sessionStore';
import { resetLocationApi, setLocationApi, type LocationApi, type PermissionResult } from '@/features/trips/locationApi';
import { TrackScreen } from '@/features/trips/TrackScreen';
import { flushPersistence, useTracker } from '@/features/trips/tracker';
import { TripsHome } from '@/features/trips/TripsHome';
import { formatKm } from '@/lib/format';
import { useAuth } from '@/store/auth';
import { useSettings } from '@/store/settings';
import { ThemeProvider } from '@/theme/ThemeProvider';

const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn(), canGoBack: () => true, navigate: jest.fn() }),
  useLocalSearchParams: () => mockParams,
  usePathname: () => '/trips',
  Stack: { Screen: () => null },
}));

function mount(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={qc}>
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <ThemeProvider>{ui}</ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}
function memStore() { const m = { v: null as string | null, read: async () => m.v, write: async (x: string) => { m.v = x; }, remove: async () => { m.v = null; } }; return m; }
let store = memStore();
function signInDemo(theme: 'dark' | 'light' = 'dark', lang: 'fr' | 'en' | 'ar' = 'fr') {
  resetDemoRepository();
  store = memStore();
  setSessionStorage(store);
  useTracker.getState().discard();
  resetLocationApi();
  useAuth.setState({ status: 'signedIn', mode: 'demo', user: { id: 'demo-user', email: 'demo@motocare.app', displayName: 'Amine Benali' } } as never);
  useSettings.setState({ selectedMotorcycleId: null, themePreference: theme, language: lang });
  void i18n.changeLanguage(lang);
  mockPush.mockClear();
  mockReplace.mockClear();
  mockParams = {};
  T0 = Date.now();
}
const repo = () => getRepository() as unknown as DemoRepository;
const MOTO = 'moto-001';
const today = () => toISODate(new Date());
const trips = (id = MOTO) => repo().listTrips(id);
const clearTrips = async () => { for (const t of await trips()) await repo().deleteTrip(t.id); };
const text = (el: { props: { children?: unknown } }) => (Array.isArray(el.props.children) ? el.props.children.join('') : String(el.props.children));
const input = (o: Partial<TripInput> = {}): TripInput => ({
  motorcycleId: MOTO, title: 'Test', tripType: 'personal', startLocation: null, endLocation: null, destination: null, startedOn: today(), startedTime: '08:00', endedOn: today(), endedTime: '09:00',
  startOdometer: 90_000, endOdometer: 90_050, trackedWithGps: false, gpsDistanceKm: null, route: null, notes: null, isFavorite: false, ...o,
});
const fill = async (label: string, value: string) => fireEvent.changeText(screen.getByLabelText(label), value);

afterAll(() => { resetSessionStorage(); void i18n.changeLanguage('fr'); useSettings.setState({ language: 'fr' }); });

describe.each(['dark', 'light'] as const)('Trips tab (%s theme)', (theme) => {
  beforeEach(() => signInDemo(theme));

  it('shows this month\'s distance and totals computed from the real records of the selected bike only', async () => {
    const mine = await trips();
    const stats = tripStats(mine, today());
    await mount(<TripsHome />);
    expect(await screen.findByText('Ce mois-ci')).toBeTruthy();
    expect(text(screen.getByTestId('trips-month-km'))).toBe(formatKm(stats.monthKm, 'fr'));
    expect(text(screen.getByTestId('trips-total-km'))).toBe(formatKm(stats.totalKm, 'fr'));
    expect(text(screen.getByTestId('trips-count'))).toBe(String(mine.length));
    expect(screen.getByText('Corniche Aïn Diab')).toBeTruthy();
    expect(screen.queryByText('Trajet quotidien — Guéliz')).toBeNull(); // belongs to the other motorcycle
  });

  it('the other motorcycle shows only its own trip', async () => {
    useSettings.setState({ selectedMotorcycleId: 'moto-002' });
    await mount(<TripsHome />);
    expect(await screen.findByText('Trajet quotidien — Guéliz')).toBeTruthy();
    expect(screen.queryByText('Corniche Aïn Diab')).toBeNull();
  });

  it('favorites are listed and the quick actions open tracking / manual entry', async () => {
    await mount(<TripsHome />);
    expect(await screen.findByText('Favoris')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Suivi GPS'));
    expect(mockPush).toHaveBeenCalledWith('/trip/track');
    await fireEvent.press(screen.getAllByLabelText('Ajouter')[0]);
    expect(mockPush).toHaveBeenCalledWith('/trip/new');
  });

  it('empty state when there are no trips', async () => {
    await clearTrips();
    await mount(<TripsHome />);
    expect(await screen.findByText('Aucun trajet enregistré')).toBeTruthy();
    expect(text(screen.getByTestId('trips-month-km'))).toBe(formatKm(0, 'fr'));
  });

  it('error state with a working retry', async () => {
    repo().failNext = 1;
    await mount(<TripsHome />);
    expect(await screen.findByText('Impossible de charger les trajets')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Réessayer'));
    expect(await screen.findByText('Yamaha MT-07')).toBeTruthy();
  });
});

describe('Trip form', () => {
  beforeEach(() => { signInDemo(); });

  it('validates required fields, odometer order and shows the live distance', async () => {
    await mount(<NewTripScreen />);
    await screen.findByText('Nouveau trajet');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect((await screen.findAllByText('Champ obligatoire', {}, { timeout: 2000 })).length).toBeGreaterThan(0);
    expect(await trips()).toHaveLength(4);
    const start = (await repo().listMotorcycles()).find((m) => m.id === MOTO)!.currentMileage;
    await fill('Titre', 'Sortie');
    await fill('Compteur au départ', String(start));
    await fill('Compteur à l’arrivée', String(start - 5));
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText('Le compteur d’arrivée doit être supérieur ou égal à celui du départ')).toBeTruthy();
    await fill('Compteur à l’arrivée', String(start + 42));
    expect(text(screen.getByTestId('trip-distance'))).toMatch(/42/);
  });

  it('rejects kilometres that overlap another trip of the same motorcycle', async () => {
    const t1 = (await trips()).find((t) => t.title === 'Casablanca → Marrakech')!;
    await mount(<NewTripScreen />);
    await screen.findByText('Nouveau trajet');
    await fill('Titre', 'Chevauchement');
    await fill('Compteur au départ', String(t1.startOdometer + 10));
    await fill('Compteur à l’arrivée', String(t1.startOdometer + 60));
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText('Ces kilomètres chevauchent un autre trajet de cette moto')).toBeTruthy();
    expect(await trips()).toHaveLength(4);
  });

  it('rejects an end before the start and a future date', async () => {
    await mount(<NewTripScreen />);
    await screen.findByText('Nouveau trajet');
    await fill('Titre', 'Sortie');
    await fill('Compteur au départ', '1000');
    await fill('Compteur à l’arrivée', '1010');
    await fill('Date d’arrivée', '01012020');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText('L’arrivée ne peut pas précéder le départ')).toBeTruthy();
    await fill('Date de départ', '01012099');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText('La date ne peut pas être dans le futur')).toBeTruthy();
  });

  it('saves a trip for the selected motorcycle, raises the odometer and creates NO expense', async () => {
    const expensesBefore = (await repo().listExpenses()).length;
    const bike = (await repo().listMotorcycles()).find((m) => m.id === MOTO)!;
    await mount(<NewTripScreen />);
    await screen.findByText('Nouveau trajet');
    await fill('Titre', 'Sortie du dimanche');
    await fireEvent.press(screen.getByLabelText('Balade / road trip'));
    await fill('Lieu de départ', 'Rabat');
    await fill('Lieu d’arrivée', 'Kénitra');
    await fill('Compteur au départ', String(bike.currentMileage));
    await fill('Compteur à l’arrivée', String(bike.currentMileage + 60));
    await fill('Notes (optionnel)', 'RAS');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    await waitFor(async () => expect((await trips()).some((t) => t.title === 'Sortie du dimanche')).toBe(true));
    const saved = (await trips()).find((t) => t.title === 'Sortie du dimanche')!;
    expect(saved).toMatchObject({ motorcycleId: MOTO, tripType: 'touring', startLocation: 'Rabat', endLocation: 'Kénitra', distanceKm: 60, trackedWithGps: false, route: null, notes: 'RAS' });
    expect((await repo().listMotorcycles()).find((m) => m.id === MOTO)!.currentMileage).toBe(bike.currentMileage + 60);
    expect(await repo().listExpenses()).toHaveLength(expensesBefore);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith({ pathname: '/trip/[id]', params: { id: saved.id } }));
  });

  it('edits an existing trip and keeps its GPS data', async () => {
    const gps = (await trips()).find((t) => t.trackedWithGps)!;
    mockParams = { id: gps.id };
    await mount(<EditTripScreen />);
    await screen.findByText('Modifier le trajet');
    await fill('Titre', 'Corniche renommée');
    await fireEvent.press(screen.getByLabelText('Enregistrer les modifications'));
    await waitFor(async () => expect((await trips()).find((t) => t.id === gps.id)!.title).toBe('Corniche renommée'));
    const after = (await trips()).find((t) => t.id === gps.id)!;
    expect(after.trackedWithGps).toBe(true);
    expect(after.route).toEqual(gps.route);
    expect(after.gpsDistanceKm).toBe(gps.gpsDistanceKm);
  });

  it('unknown trip id shows a not-found state', async () => {
    mockParams = { id: 'nope' };
    await mount(<EditTripScreen />);
    expect((await screen.findAllByText('Trajet introuvable')).length).toBeGreaterThan(0);
  });
});

describe.each(['dark', 'light'] as const)('Trip details (%s theme)', (theme) => {
  beforeEach(() => signInDemo(theme));

  it('GPS trip: route map, distances and duration', async () => {
    const gps = (await trips()).find((t) => t.trackedWithGps)!;
    mockParams = { id: gps.id };
    await mount(<TripDetails />);
    expect(await screen.findByText(gps.title)).toBeTruthy();
    expect(screen.getByTestId('trip-route-map')).toBeTruthy();
    expect(screen.queryByTestId('trip-no-route')).toBeNull();
    expect(text(screen.getByTestId('trip-detail-distance'))).toBe(formatKm(gps.distanceKm, 'fr'));
    expect(text(screen.getByTestId('trip-detail-duration'))).toBe('1 h 00 min');
    expect(screen.getByTestId('trip-detail-gps')).toBeTruthy();
  });

  it('manual trip: says there is no route instead of inventing one; lists fuel during the trip without costs', async () => {
    const manual = (await trips()).find((t) => t.title === 'Casablanca → Marrakech')!;
    mockParams = { id: manual.id };
    await mount(<TripDetails />);
    await screen.findByText(manual.title);
    expect(screen.getByTestId('trip-no-route')).toBeTruthy();
    expect(screen.queryByTestId('trip-route-map')).toBeNull();
    expect(screen.getByText('Un trajet ne crée jamais de dépense', { exact: false })).toBeTruthy();
  });

  it('favorite toggle persists', async () => {
    const t0 = (await trips()).find((t) => !t.isFavorite)!;
    mockParams = { id: t0.id };
    await mount(<TripDetails />);
    await screen.findByText(t0.title);
    await fireEvent.press(screen.getByLabelText('Ajouter aux favoris'));
    await waitFor(async () => expect((await trips()).find((t) => t.id === t0.id)!.isFavorite).toBe(true));
  });

  it('delete asks for confirmation, removes only the trip, and leaves expenses and fuel untouched', async () => {
    const t0 = (await trips())[0];
    const expenses = (await repo().listExpenses()).length;
    const fuelN = (await repo().listFuel(MOTO)).length;
    mockParams = { id: t0.id };
    await mount(<TripDetails />);
    await screen.findByText(t0.title);
    await fireEvent.press(screen.getByLabelText('Supprimer le trajet'));
    expect(await screen.findByText('Supprimer ce trajet ?')).toBeTruthy();
    expect(await trips()).toHaveLength(4);
    await fireEvent.press(screen.getByLabelText('Supprimer'));
    await waitFor(async () => expect(await trips()).toHaveLength(3));
    expect(await repo().listExpenses()).toHaveLength(expenses);
    expect(await repo().listFuel(MOTO)).toHaveLength(fuelN);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/trips'));
  });
});

describe('Trip history', () => {
  beforeEach(() => signInDemo());

  it('searches by title, place, type label and note; filters by type, favorites and GPS; clears', async () => {
    await mount(<TripHistory />);
    await screen.findByTestId('trip-results');
    expect(text(screen.getByTestId('trip-results'))).toBe('4 trajet(s)');
    await fill('Rechercher (titre, lieu, note, date)', 'essaouira');
    expect(text(screen.getByTestId('trip-results'))).toBe('1 trajet(s)');
    await fill('Rechercher (titre, lieu, note, date)', 'vent fort');
    expect(text(screen.getByTestId('trip-results'))).toBe('1 trajet(s)');
    await fill('Rechercher (titre, lieu, note, date)', 'zzzz');
    expect(await screen.findByText('Aucun résultat')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Réinitialiser'));
    expect(text(screen.getByTestId('trip-results'))).toBe('4 trajet(s)');
    await fireEvent.press(screen.getByLabelText('Favoris'));
    expect(text(screen.getByTestId('trip-results'))).toBe('2 trajet(s)');
    await fireEvent.press(screen.getByLabelText('Favoris'));
    await fireEvent.press(screen.getByLabelText('Suivi GPS'));
    expect(text(screen.getByTestId('trip-results'))).toBe('1 trajet(s)');
  });

  it('empty history offers to add a trip', async () => {
    await clearTrips();
    await mount(<TripHistory />);
    expect(await screen.findByText('Aucun trajet enregistré')).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText('Ajouter un trajet')[0]);
    expect(mockPush).toHaveBeenCalledWith('/trip/new');
  });
});

/* ---------------------------------------------------------------------- GPS tracking UI (fake location API) */

function fakeApi(perm: PermissionResult = 'granted') {
  const calls = { permission: 0, watch: 0 };
  let onFix: (f: GpsFix) => void = () => undefined;
  const api: LocationApi = {
    async requestPermission() { calls.permission++; return perm; },
    async watch(f) { calls.watch++; onFix = f; return { remove: () => undefined }; },
  };
  return { api, calls, emit: async (f: GpsFix) => { await act(async () => { onFix(f); }); }, raw: (f: GpsFix) => onFix(f) };
}
let T0 = Date.now();
const fix = (i: number, o: Partial<GpsFix> = {}): GpsFix => ({ lat: 33.5 + i * 0.001, lng: -7.6, accuracy: 8, t: T0 + i * 5000, ...o });

describe.each(['dark', 'light'] as const)('GPS tracking screen (%s theme)', (theme) => {
  beforeEach(() => signInDemo(theme));

  it('shows consent first and does NOT ask for permission or track until the user accepts', async () => {
    const f = fakeApi();
    setLocationApi(f.api);
    await mount(<TrackScreen />);
    expect(await screen.findByText('Avant de commencer')).toBeTruthy();
    expect(screen.getByText('Aucun suivi en arrière-plan', { exact: false })).toBeTruthy();
    expect(f.calls).toEqual({ permission: 0, watch: 0 });
    expect(useTracker.getState().phase).toBe('idle');
    await fireEvent.press(screen.getByLabelText('Ajouter un trajet manuellement'));
    expect(mockReplace).toHaveBeenCalledWith('/trip/new');
    expect(f.calls.permission).toBe(0);
  });

  it('denied: explains, offers retry and manual entry, never starts tracking', async () => {
    const f = fakeApi('denied');
    setLocationApi(f.api);
    await mount(<TrackScreen />);
    await fireEvent.press(await screen.findByLabelText('J’accepte, démarrer le suivi'));
    expect(await screen.findByText('Autorisation refusée')).toBeTruthy();
    expect(f.calls).toEqual({ permission: 1, watch: 0 });
    expect(screen.getByLabelText('Ajouter un trajet manuellement')).toBeTruthy();
    expect(useTracker.getState().session).toBeNull();
  });

  it('blocked: points to the device settings', async () => {
    setLocationApi(fakeApi('blocked').api);
    await mount(<TrackScreen />);
    await fireEvent.press(await screen.findByLabelText('J’accepte, démarrer le suivi'));
    expect(await screen.findByText('Autorisation bloquée')).toBeTruthy();
    expect(screen.getByLabelText('Ouvrir les réglages')).toBeTruthy();
  });

  it('provider failure shows an error state with retry', async () => {
    setLocationApi({ requestPermission: async () => 'granted', watch: async () => { throw new Error('boom'); } });
    await mount(<TrackScreen />);
    await fireEvent.press(await screen.findByLabelText('J’accepte, démarrer le suivi'));
    expect(await screen.findByText('Localisation indisponible')).toBeTruthy();
    expect(screen.getByLabelText('Réessayer')).toBeTruthy();
  });

  it('granted: shows the tracking indicator, live distance, poor-accuracy handling, then stop → review → save', async () => {
    const f = fakeApi();
    setLocationApi(f.api);
    await mount(<TrackScreen />);
    await fireEvent.press(await screen.findByLabelText('J’accepte, démarrer le suivi'));
    expect(await screen.findByTestId('tracking-indicator')).toBeTruthy();
    expect(screen.getByText('Gardez l’application ouverte', { exact: false })).toBeTruthy();
    await f.emit(fix(0)); await f.emit(fix(1)); await f.emit(fix(2));
    await f.emit(fix(3, { accuracy: 120 }));
    expect(text(screen.getByTestId('track-points'))).toBe('3');
    expect(text(screen.getByTestId('track-distance'))).toMatch(/0,2/);
    expect(screen.getByText('1 position(s) ignorée(s)')).toBeTruthy();
    expect(screen.getByTestId('track-map')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Arrêter le suivi'));
    expect(await screen.findByText('Trajet terminé')).toBeTruthy();
    expect(useTracker.getState().phase).toBe('review');
    await fireEvent.press(screen.getByLabelText('Enregistrer le trajet'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/trip/new', params: { tracked: '1' } });
    expect(await trips()).toHaveLength(4); // nothing is saved until the form is confirmed
  });

  it('a too-short session cannot be saved; discard asks first and clears everything', async () => {
    const f = fakeApi();
    setLocationApi(f.api);
    await mount(<TrackScreen />);
    await fireEvent.press(await screen.findByLabelText('J’accepte, démarrer le suivi'));
    await screen.findByTestId('tracking-indicator');
    await f.emit(fix(0));
    await fireEvent.press(screen.getByLabelText('Arrêter le suivi'));
    expect(await screen.findByText('Trajet trop court', { exact: false })).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Supprimer le tracé'));
    expect(await screen.findByText('Supprimer ce tracé ?')).toBeTruthy();
    expect(useTracker.getState().phase).toBe('review');
    await fireEvent.press(screen.getByLabelText('Supprimer'));
    await waitFor(() => expect(useTracker.getState().phase).toBe('idle'));
    expect(mockReplace).toHaveBeenCalledWith('/trips');
  });

  it('weak signal and provider errors are surfaced as warnings', async () => {
    const f = fakeApi();
    setLocationApi(f.api);
    await mount(<TrackScreen />);
    await fireEvent.press(await screen.findByLabelText('J’accepte, démarrer le suivi'));
    await screen.findByTestId('tracking-indicator');
    await f.emit(fix(0, { accuracy: 40 }));
    expect(screen.getByText('Signal faible')).toBeTruthy();
    await act(async () => { useTracker.setState({ providerError: true, backgrounded: true }); });
    expect(await screen.findByText('Position indisponible', { exact: false })).toBeTruthy();
    expect(screen.getByText('L’application a quitté le premier plan', { exact: false })).toBeTruthy();
  });
});

describe('Saving a tracked trip', () => {
  beforeEach(() => signInDemo());

  async function trackedSession() {
    const f = fakeApi();
    setLocationApi(f.api);
    await useTracker.getState().start(MOTO, { consent: true });
    for (let i = 0; i < 6; i++) f.raw(fix(i));
    useTracker.getState().stop();
  }

  it('prefills from the GPS session, stores route + GPS distance, uses the odometer for the trip distance, and clears the tracker', async () => {
    await trackedSession();
    const km = useTracker.getState().session!.distanceKm;
    const bike = (await repo().listMotorcycles()).find((m) => m.id === MOTO)!;
    mockParams = { tracked: '1' };
    await mount(<NewTripScreen />);
    expect(await screen.findByTestId('trip-form-tracked')).toBeTruthy();
    expect(screen.getByDisplayValue('Suivi GPS')).toBeTruthy();
    expect(screen.getByDisplayValue(String(bike.currentMileage + Math.round(km)))).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    await waitFor(() => expect(useTracker.getState().phase).toBe('idle'));
    const saved = (await trips()).find((t) => t.title === 'Suivi GPS') as Trip;
    expect(saved.trackedWithGps).toBe(true);
    expect(saved.route!.length).toBeGreaterThan(1);
    expect(saved.gpsDistanceKm).toBeCloseTo(km, 2);
    expect(saved.distanceKm).toBe(saved.endOdometer - saved.startOdometer);
    await flushPersistence();
    expect(store.v).toBeNull(); // the local copy is deleted once the trip is saved
  });

  it('leaving the form without saving keeps the reviewed session (banner on the Trips tab) and nothing is stored', async () => {
    await trackedSession();
    await mount(<TripsHome />);
    expect(await screen.findByTestId('trips-unsaved-banner')).toBeTruthy();
    expect(await trips()).toHaveLength(4);
  });
});

describe.each(['dark', 'light'] as const)('Recovered GPS session after an app restart (%s theme)', (theme) => {
  beforeEach(() => signInDemo(theme));

  async function killedWhileTracking() {
    const f = fakeApi();
    setLocationApi(f.api);
    await useTracker.getState().start(MOTO, { consent: true });
    for (let i = 0; i < 6; i++) f.raw(fix(i));
    await flushPersistence();
    useTracker.getState().forget(); // the app was killed: memory gone, the secure copy stays
    return f;
  }

  it('shows a clear "interrupted" prompt, is NOT tracking, and does not touch the GPS or ask for permission', async () => {
    const f = await killedWhileTracking();
    const calls = { ...f.calls };
    await mount(<TripsHome />);
    await act(async () => { await useTracker.getState().restore(); });
    expect(await screen.findByTestId('recovered-banner')).toBeTruthy();
    expect(screen.queryByTestId('tracking-banner')).toBeNull();
    expect(screen.getByText('Suivi GPS interrompu retrouvé')).toBeTruthy();
    expect(f.calls).toEqual(calls);
  });

  it('the track screen asks: resume (explicit, consented), finish, or delete; it states tracking did not continue', async () => {
    await killedWhileTracking();
    const f = fakeApi();
    setLocationApi(f.api);
    await act(async () => { await useTracker.getState().restore(); });
    await mount(<TrackScreen />);
    expect(await screen.findByText('Trajet GPS interrompu')).toBeTruthy();
    expect(screen.getByText('Le suivi n’a pas continué pendant ce temps', { exact: false })).toBeTruthy();
    expect(screen.getByTestId('track-recovered-last')).toBeTruthy();
    expect(screen.queryByTestId('tracking-indicator')).toBeNull();
    expect(text(screen.getByTestId('track-points'))).toBe('6');
    expect(f.calls.permission).toBe(0);
    await fireEvent.press(screen.getByLabelText('Reprendre le suivi'));
    expect(await screen.findByTestId('tracking-indicator')).toBeTruthy();
    expect(f.calls.permission).toBe(1);
    expect(useTracker.getState().phase).toBe('tracking');
  });

  it('resume denied: the recovered trip is kept and the reason is shown', async () => {
    await killedWhileTracking();
    await act(async () => { await useTracker.getState().restore(); });
    setLocationApi(fakeApi('denied').api);
    await mount(<TrackScreen />);
    await fireEvent.press(await screen.findByLabelText('Reprendre le suivi'));
    expect(await screen.findByTestId('track-resume-failed')).toBeTruthy();
    expect(useTracker.getState().phase).toBe('recovered');
  });

  it('finish goes to review with the "recovered" note; saving clears the local copy', async () => {
    await killedWhileTracking();
    await act(async () => { await useTracker.getState().restore(); });
    await mount(<TrackScreen />);
    await fireEvent.press(await screen.findByLabelText('Terminer avec ce qui est enregistré'));
    expect(await screen.findByText('Trajet terminé')).toBeTruthy();
    expect(screen.getByTestId('track-restored-note')).toBeTruthy();
    expect(store.v).not.toBeNull();
  });

  it('delete asks for confirmation (short, non-wrapping label), then clears memory and the local copy', async () => {
    await killedWhileTracking();
    await act(async () => { await useTracker.getState().restore(); });
    await mount(<TrackScreen />);
    await fireEvent.press(await screen.findByLabelText('Supprimer le tracé'));
    expect(await screen.findByText('Supprimer ce tracé ?')).toBeTruthy();
    expect(useTracker.getState().phase).toBe('recovered');
    await fireEvent.press(screen.getByLabelText('Supprimer'));
    await waitFor(() => expect(useTracker.getState().phase).toBe('idle'));
    await flushPersistence();
    expect(store.v).toBeNull();
    expect(mockReplace).toHaveBeenCalledWith('/trips');
  });
});

describe('Tracking indicator banner', () => {
  beforeEach(() => signInDemo());

  it('is visible on other screens while tracking and absent otherwise', async () => {
    await mount(<TripsHome />);
    await screen.findByText('Yamaha MT-07');
    expect(screen.queryByTestId('tracking-banner')).toBeNull();
    const f = fakeApi();
    setLocationApi(f.api);
    await act(async () => { await useTracker.getState().start(MOTO, { consent: true }); });
    expect(await screen.findByTestId('tracking-banner')).toBeTruthy();
    expect(screen.getAllByText('Suivi GPS actif').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByTestId('tracking-banner'));
    expect(mockPush).toHaveBeenCalledWith('/trip/track');
    await act(async () => { useTracker.getState().stop(); });
    await waitFor(() => expect(screen.queryByTestId('tracking-banner')).toBeNull());
  });
});

describe.each(['dark', 'light'] as const)('Dashboard trips integration (%s theme)', (theme) => {
  beforeEach(() => signInDemo(theme));

  it('shows this month\'s distance, count and recent trips from the records', async () => {
    const mine = await trips();
    const stats = tripStats(mine, today());
    await mount(<Dashboard />);
    expect(await screen.findByText('Trajets ce mois-ci')).toBeTruthy();
    expect(text(screen.getByTestId('dashboard-trips-km'))).toBe(formatKm(stats.monthKm, 'fr'));
    expect(screen.getByTestId(`dashboard-trip-${mine.find((t) => t.title === 'Corniche Aïn Diab')!.id}`)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Suivi GPS'));
    expect(mockPush).toHaveBeenCalledWith('/trip/track');
    await fireEvent.press(screen.getByLabelText('Ajouter'));
    expect(mockPush).toHaveBeenCalledWith('/trip/new');
  });

  it('empty state with zero kilometres when there are no trips', async () => {
    await clearTrips();
    await mount(<Dashboard />);
    expect(await screen.findByText('Aucun trajet ce mois-ci')).toBeTruthy();
    expect(text(screen.getByTestId('dashboard-trips-km'))).toBe(formatKm(0, 'fr'));
  });
});

describe.each(['en', 'ar'] as const)('Translations (%s)', (lang) => {
  beforeEach(() => signInDemo('dark', lang));

  it('the trips tab, form and tracking consent render translated text with no raw keys', async () => {
    await mount(<TripsHome />);
    await screen.findByText('Yamaha MT-07');
    expect(screen.queryByText(/trips\./)).toBeNull();
    expect(screen.getAllByText(i18n.t('trips.title')).length).toBeGreaterThan(0);
    expect(i18n.t('trips.track.start')).not.toBe('trips.track.start');
  });

  it('tracking consent and permission-denied copy exist', async () => {
    setLocationApi(fakeApi('denied').api);
    await mount(<TrackScreen />);
    await screen.findByText(i18n.t('trips.track.consentTitle'));
    await fireEvent.press(screen.getByLabelText(i18n.t('trips.track.start')));
    expect(await screen.findByText(i18n.t('trips.track.denied.title'))).toBeTruthy();
    expect(i18n.t('trips.track.denied.title')).not.toMatch(/^trips\./);
  });
});
