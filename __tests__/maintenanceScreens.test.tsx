import '@/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import i18n from 'i18next';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import MaintenanceDetails from '@/app/service/[id]';
import MaintenanceHistory from '@/app/service/history';
import NewMaintenanceScreen from '@/app/service/new';
import RemindersScreen from '@/app/service/reminders';
import { getRepository, resetDemoRepository } from '@/data';
import { MaintenanceHome } from '@/features/maintenance/MaintenanceHome';
import { useAuth } from '@/store/auth';
import { useSettings } from '@/store/settings';
import { ThemeProvider } from '@/theme/ThemeProvider';

const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn(), canGoBack: () => true, navigate: jest.fn() }),
  useLocalSearchParams: () => mockParams,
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
function signInDemo(theme: 'dark' | 'light' = 'dark', lang: 'fr' | 'en' | 'ar' = 'fr') {
  resetDemoRepository();
  useAuth.setState({ status: 'signedIn', mode: 'demo', user: { id: 'demo-user', email: 'demo@motocare.app', displayName: 'Amine Benali' } } as never);
  useSettings.setState({ selectedMotorcycleId: null, themePreference: theme, language: lang });
  void i18n.changeLanguage(lang);
  mockPush.mockClear();
  mockReplace.mockClear();
  mockParams = {};
}
const repo = () => getRepository();
const firstMoto = async () => (await repo().listMotorcycles())[0];

afterAll(() => { void i18n.changeLanguage('fr'); useSettings.setState({ language: 'fr' }); });

describe.each(['dark', 'light'] as const)('Maintenance home (%s theme)', (theme) => {
  beforeEach(() => signInDemo(theme));

  it('shows overdue, upcoming, statistics and recent history from the bike\'s real data', async () => {
    await mount(<MaintenanceHome />);
    expect(await screen.findByText('Vidange moteur')).toBeTruthy(); // overdue reminder
    for (const s of ['En retard', 'À venir', 'Statistiques', 'Historique récent', 'Total dépensé']) expect(screen.getAllByText(s).length).toBeGreaterThan(0);
    expect(screen.getByText('4 200 DH')).toBeTruthy(); // sum of the 8 seeded records of the MT-07 (computed, not hardcoded in UI)
    expect(screen.getAllByText('En retard').length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText('Ajouter un entretien').length).toBeGreaterThan(0);
  });

  it('quick action navigates to the add form', async () => {
    await mount(<MaintenanceHome />);
    await screen.findByText('Statistiques');
    await fireEvent.press(screen.getAllByLabelText('Ajouter un entretien')[0]);
    expect(mockPush).toHaveBeenCalledWith('/service/new');
  });

  it('"Marquer comme fait" opens the form preset with that reminder', async () => {
    await mount(<MaintenanceHome />);
    await screen.findByText('Vidange moteur');
    await fireEvent.press(screen.getAllByText('Marquer comme fait')[0]);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/service/new', params: { scheduleId: 'sch-001' } });
  });

  it('empty state for a bike with no records and no reminders', async () => {
    const m = await repo().createMotorcycle({ brand: 'Kawasaki', model: 'Z650', year: 2022, engineCc: 649, registrationNumber: null, currentMileage: 100, purchaseDate: null, tankCapacityL: null, avgConsumptionL100: null, photoPath: null, notes: null });
    useSettings.setState({ selectedMotorcycleId: m.id });
    await mount(<MaintenanceHome />);
    expect(await screen.findByText('Aucun entretien enregistré')).toBeTruthy();
    expect(screen.getByText('Aucun rappel configuré')).toBeTruthy();
    expect(screen.getByText('Les statistiques apparaîtront après votre premier entretien.')).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText('Ajouter un entretien').at(-1)!);
    expect(mockPush).toHaveBeenCalledWith('/service/new');
  });

  it('no motorcycle -> asks to add one', async () => {
    for (const m of await repo().listMotorcycles()) await repo().deleteMotorcycle(m.id);
    await mount(<MaintenanceHome />);
    expect(await screen.findByText('Aucune moto sélectionnée')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Ajouter une moto'));
    expect(mockPush).toHaveBeenCalledWith('/garage/new');
  });

  it('error state with a working retry', async () => {
    (repo() as unknown as { failNext: number }).failNext = 1;
    await mount(<MaintenanceHome />);
    expect(await screen.findByText('Impossible de charger l’entretien')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Réessayer'));
    expect(await screen.findByText('Statistiques')).toBeTruthy();
  });

  it('only shows the SELECTED motorcycle\'s maintenance', async () => {
    const [, honda] = await repo().listMotorcycles();
    useSettings.setState({ selectedMotorcycleId: honda.id });
    await mount(<MaintenanceHome />);
    expect((await screen.findAllByText('Vidange scooter')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Vidange moteur')).toBeNull();
    expect(screen.queryByText('Pneus Michelin Road 6 (paire)')).toBeNull();
  });
});

describe.each([
  ['fr', 'Entretien', 'En retard', 'Statistiques'],
  ['en', 'Maintenance', 'Overdue', 'Statistics'],
  ['ar', 'الصيانة', 'متأخرة', 'إحصائيات'],
] as const)('Maintenance home in %s', (lang, title, overdue, stats) => {
  it.each(['dark', 'light'] as const)('is fully translated (%s)', async (theme) => {
    signInDemo(theme, lang);
    await mount(<MaintenanceHome />);
    expect(await screen.findByText(stats)).toBeTruthy(); // wait for data (skeleton has no text)
    expect(screen.getAllByText(title).length).toBeGreaterThan(0);
    expect(screen.getAllByText(overdue).length).toBeGreaterThan(0);
    // no raw translation key may leak into the UI
    expect(screen.queryAllByText(/^(maintenance|dashboard|common|garage)\.[a-zA-Z_.]+$/)).toHaveLength(0);
  });
});

describe('History: search and filter', () => {
  beforeEach(() => signInDemo());

  it('lists the bike\'s records newest first and filters by search text', async () => {
    await mount(<MaintenanceHome />); // warm nothing; separate mount below
    await mount(<MaintenanceHistory />);
    expect(await screen.findByText('Levier d’embrayage remplacé')).toBeTruthy();
    expect(screen.getByText('8 résultat(s)')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Rechercher (titre, garage, notes)'), 'levier');
    expect(await screen.findByText('1 résultat(s)')).toBeTruthy();
    expect(screen.queryByText('Plaquettes avant')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Rechercher (titre, garage, notes)'), 'zzzz');
    expect(await screen.findByText('Aucun résultat')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Réinitialiser'));
    expect(await screen.findByText('8 résultat(s)')).toBeTruthy();
  });

  it('filters by category chips (multi-select) and "Tous" resets', async () => {
    await mount(<MaintenanceHistory />);
    await screen.findByText('8 résultat(s)');
    await fireEvent.press(screen.getByLabelText('Réparation'));
    expect(await screen.findByText('1 résultat(s)')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Pneus'));
    expect(await screen.findByText('2 résultat(s)')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Tous'));
    expect(await screen.findByText('8 résultat(s)')).toBeTruthy();
  });

  it('searches by garage name', async () => {
    await mount(<MaintenanceHistory />);
    await screen.findByText('8 résultat(s)');
    await fireEvent.changeText(screen.getByLabelText('Rechercher (titre, garage, notes)'), 'maarif');
    expect(await screen.findByText('2 résultat(s)')).toBeTruthy(); // vidange + levier were done at the same garage
  });
});

describe('Add maintenance form', () => {
  beforeEach(() => signInDemo());

  it('shows required-field errors, then saves, mirrors the expense and opens the new record', async () => {
    await mount(<NewMaintenanceScreen />);
    await screen.findByLabelText('Intitulé');
    // clear mileage and title, submit
    await fireEvent.changeText(screen.getByLabelText('Kilométrage'), '');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect((await screen.findAllByText('Champ obligatoire')).length).toBeGreaterThanOrEqual(2);

    await fireEvent.press(screen.getByLabelText('Bougie'));
    expect(screen.getByLabelText('Intitulé').props.value).toBe('Bougie'); // title follows the category until edited
    await fireEvent.changeText(screen.getByLabelText('Kilométrage'), '26000');
    await fireEvent.changeText(screen.getByLabelText('Coût'), '120,50');
    await fireEvent.changeText(screen.getByLabelText('Garage ou prestataire'), 'Atelier Test');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));

    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    const m = await firstMoto();
    const list = await repo().listMaintenance(m.id);
    const created = list.find((r) => r.title === 'Bougie')!;
    expect(created).toMatchObject({ serviceType: 'spark_plug', mileage: 26000, cost: 120.5, provider: 'Atelier Test' });
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/service/[id]', params: { id: created.id } });
    const exp = (await repo().listExpenses()).filter((e) => e.sourceId === created.id);
    expect(exp).toEqual([expect.objectContaining({ amount: 120.5, category: 'maintenance' })]);
    expect((await firstMoto()).currentMileage).toBe(26000); // odometer bumped (was 25 535)
  });

  it('rejects next mileage that does not exceed the service mileage', async () => {
    await mount(<NewMaintenanceScreen />);
    await screen.findByLabelText('Intitulé');
    await fireEvent.changeText(screen.getByLabelText('Intitulé'), 'Test');
    await fireEvent.changeText(screen.getByLabelText('Kilométrage'), '26000');
    await fireEvent.changeText(screen.getByLabelText('Au kilométrage'), '26000');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText('Doit dépasser le kilométrage de l’entretien')).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('"mark as done" presets category, title and linked reminder', async () => {
    mockParams = { scheduleId: 'sch-001' };
    await mount(<NewMaintenanceScreen />);
    await screen.findByLabelText('Intitulé');
    expect(screen.getByLabelText('Intitulé').props.value).toBe('Vidange moteur');
    expect(screen.getByLabelText('Huile moteur').props.accessibilityState.checked).toBe(true);
    expect(screen.getByLabelText('Vidange moteur', { exact: true })).toBeTruthy();
  });
});

describe('Maintenance detail + delete', () => {
  beforeEach(() => signInDemo());

  it('shows the full record, then deletes it with confirmation and removes its expense', async () => {
    const m = await firstMoto();
    const target = (await repo().listMaintenance(m.id)).find((r) => r.title === 'Levier d’embrayage remplacé')!;
    expect((await repo().listExpenses()).some((e) => e.sourceId === target.id)).toBe(true);
    mockParams = { id: target.id };
    await mount(<MaintenanceDetails />);
    expect((await screen.findAllByText('Levier d’embrayage remplacé')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Garage Moto Maarif').length).toBeGreaterThan(0);
    expect(screen.getByText('Levier tordu après une chute à l’arrêt.')).toBeTruthy();
    expect(screen.getByText('650 DH')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Supprimer l’entretien'));
    expect(await screen.findByText('Supprimer cet entretien ?')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Annuler'));
    expect((await repo().listMaintenance(m.id)).some((r) => r.id === target.id)).toBe(true); // cancel keeps it

    await fireEvent.press(screen.getByLabelText('Supprimer l’entretien'));
    await fireEvent.press(screen.getByLabelText('Supprimer'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/maintenance'));
    expect((await repo().listMaintenance(m.id)).some((r) => r.id === target.id)).toBe(false);
    expect((await repo().listExpenses()).some((e) => e.sourceId === target.id)).toBe(false);
  });

  it('unknown / foreign record id -> not-found state, not a crash', async () => {
    mockParams = { id: 'does-not-exist' };
    await mount(<MaintenanceDetails />);
    expect((await screen.findAllByText('Entretien introuvable')).length).toBeGreaterThan(0);
  });

  it('a record of ANOTHER motorcycle is not shown under the selected one', async () => {
    const [, honda] = await repo().listMotorcycles();
    const foreign = (await repo().listMaintenance(honda.id))[0];
    mockParams = { id: foreign.id }; // selected bike is the Yamaha
    await mount(<MaintenanceDetails />);
    expect((await screen.findAllByText('Entretien introuvable')).length).toBeGreaterThan(0);
  });
});

describe('Reminders screen', () => {
  beforeEach(() => signInDemo());

  it('lists reminders with their live status and opens one', async () => {
    await mount(<RemindersScreen />);
    expect(await screen.findByText('Vidange moteur')).toBeTruthy();
    expect(screen.getByText('Liquide de frein')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/^Vidange moteur, En retard/));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/service/reminders/[id]', params: { id: 'sch-001' } });
  });

  it('empty state when the bike has no reminders, with a call to action', async () => {
    const m = await repo().createMotorcycle({ brand: 'Kawasaki', model: 'Z650', year: null, engineCc: null, registrationNumber: null, currentMileage: 0, purchaseDate: null, tankCapacityL: null, avgConsumptionL100: null, photoPath: null, notes: null });
    useSettings.setState({ selectedMotorcycleId: m.id });
    await mount(<RemindersScreen />);
    expect(await screen.findByText('Aucun rappel')).toBeTruthy();
    await act(async () => { await fireEvent.press(screen.getAllByLabelText('Ajouter un rappel').at(-1)!); });
    expect(mockPush).toHaveBeenCalledWith('/service/reminders/new');
  });
});
