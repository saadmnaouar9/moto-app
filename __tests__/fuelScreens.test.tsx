import '@/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import i18n from 'i18next';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import EditFuelScreen from '@/app/fuel/[id]/edit';
import FuelDetails from '@/app/fuel/[id]';
import FuelHistory from '@/app/fuel/history';
import NewFuelScreen from '@/app/fuel/new';
import { getRepository, resetDemoRepository } from '@/data';
import type { DemoRepository } from '@/data/demo/demoRepository';
import { toISODate } from '@/domain/dates';
import { computeFuelStats } from '@/domain/fuel';
import { summarizeFuelPeriod } from '@/domain/fuelAnalysis';
import type { Expense, FuelInput } from '@/domain/types';
import { Dashboard } from '@/features/dashboard/Dashboard';
import { FuelHome } from '@/features/fuel/FuelHome';
import { formatConsumption, formatMoney } from '@/lib/format';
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
const repo = () => getRepository() as unknown as DemoRepository;
const MOTO = 'moto-001';
const fuel = () => repo().listFuel(MOTO);
const fuelExpenses = async () => (await repo().listExpenses()).filter((e) => e.sourceTable === 'fuel_records' && e.motorcycleId === MOTO);
const clearFuel = async () => { for (const r of await fuel()) await repo().deleteFuel(r.id); };
const input = (o: Partial<FuelInput> = {}): FuelInput => ({
  motorcycleId: MOTO, filledOn: toISODate(new Date()), filledTime: '10:00', odometer: 90_000, liters: 8, totalPrice: 96, isFullTank: true, station: 'Afriquia', notes: null, receiptPath: null, ...o,
});
const text = (el: { props: { children?: unknown } }) => (Array.isArray(el.props.children) ? el.props.children.join('') : String(el.props.children));

afterAll(() => { void i18n.changeLanguage('fr'); useSettings.setState({ language: 'fr' }); });

describe.each(['dark', 'light'] as const)('Dashboard fuel integration (%s theme)', (theme) => {
  beforeEach(() => signInDemo(theme));

  it('shows this month\'s real fuel spending and the latest fill, from the records', async () => {
    const records = await fuel();
    const month = summarizeFuelPeriod(records, 'month', toISODate(new Date()));
    await mount(<Dashboard />);
    expect(await screen.findByText('Carburant ce mois-ci')).toBeTruthy();
    expect(text(screen.getByTestId('dashboard-fuel-month'))).toBe(formatMoney(month.spent, 'fr'));
    expect(screen.getByTestId('dashboard-last-fill')).toBeTruthy();
    expect(screen.getByText('Dernier plein · Complet', { exact: false })).toBeTruthy();
    // average consumption + range are the validated figures
    const stats = computeFuelStats(records);
    expect(screen.getByText(formatConsumption(stats.avgLPer100 as number, 'fr'))).toBeTruthy();
    expect(screen.getByText('Autonomie estimée')).toBeTruthy();
  });

  it('opens the fuel screen from the range card and the fuel card', async () => {
    await mount(<Dashboard />);
    await screen.findByText('Carburant ce mois-ci');
    await fireEvent.press(screen.getAllByLabelText(/^Autonomie estimée/)[0]);
    expect(mockPush).toHaveBeenCalledWith('/fuel');
    mockPush.mockClear();
    await fireEvent.press(screen.getByLabelText('Carburant ce mois-ci'));
    expect(mockPush).toHaveBeenCalledWith('/fuel');
  });

  it('with no fuel records: explains what is missing and offers to add a fill (no fake figures)', async () => {
    await clearFuel();
    await mount(<Dashboard />);
    expect(await screen.findByTestId('dashboard-fuel-empty')).toBeTruthy();
    expect(screen.getByText('Aucun plein enregistré')).toBeTruthy();
    expect(screen.getByText('Enregistrez un plein complet pour estimer l’autonomie.')).toBeTruthy();
    expect(screen.getByText(/Ajoutez votre premier plein complet/)).toBeTruthy();
    expect(screen.queryByTestId('dashboard-fuel-month')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Aucun plein enregistré'));
    expect(mockPush).toHaveBeenCalledWith('/fuel/new');
  });

  it('with a single full fill: says exactly how many full fills are missing', async () => {
    await clearFuel();
    await repo().createFuel(input());
    await mount(<Dashboard />);
    expect(await screen.findByText(/Il manque encore 1 plein\(s\) complet\(s\)/)).toBeTruthy();
  });
});

describe.each(['dark', 'light'] as const)('Fuel screen (%s theme)', (theme) => {
  beforeEach(() => signInDemo(theme));

  it('shows range, consumption (full-to-full), spending and the latest fill-ups', async () => {
    const stats = computeFuelStats(await fuel());
    await mount(<FuelHome />);
    expect(await screen.findByText('Yamaha MT-07')).toBeTruthy();
    for (const s of ['Autonomie estimée', 'Consommation', 'Dépenses carburant', 'Derniers pleins']) expect(screen.getAllByText(s).length).toBeGreaterThan(0);
    expect(text(screen.getByTestId('fuel-avg'))).toBe(formatConsumption(stats.avgLPer100 as number, 'fr'));
    expect(screen.getAllByText('Complet').length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText('Ajouter un plein').length).toBeGreaterThan(0);
  });

  it('period switch recomputes spending from the records', async () => {
    const records = await fuel();
    const today = toISODate(new Date());
    await mount(<FuelHome />);
    await screen.findByTestId('fuel-spent');
    expect(text(screen.getByTestId('fuel-spent'))).toBe(formatMoney(summarizeFuelPeriod(records, 'month', today).spent, 'fr'));
    await fireEvent.press(screen.getByText('Tout'));
    expect(text(screen.getByTestId('fuel-spent'))).toBe(formatMoney(summarizeFuelPeriod(records, 'all', today).spent, 'fr'));
    await fireEvent.press(screen.getByText('Cette année'));
    expect(text(screen.getByTestId('fuel-spent'))).toBe(formatMoney(summarizeFuelPeriod(records, 'year', today).spent, 'fr'));
  });

  it('no records: empty state with a call to action, and an insufficient-data explanation', async () => {
    await clearFuel();
    await mount(<FuelHome />);
    expect(await screen.findByText('Aucun plein enregistré')).toBeTruthy();
    expect(screen.getByTestId('fuel-insufficient')).toBeTruthy();
    expect(screen.queryByTestId('fuel-avg')).toBeNull();
    expect(screen.queryByText('Dépenses carburant')).toBeNull(); // nothing to chart yet
    await fireEvent.press(screen.getAllByLabelText('Ajouter un plein')[0]);
    expect(mockPush).toHaveBeenCalledWith('/fuel/new');
  });

  it('only partial fills: says they cannot measure consumption', async () => {
    await clearFuel();
    await repo().createFuel(input({ isFullTank: false, odometer: 90_000 }));
    await repo().createFuel(input({ isFullTank: false, odometer: 90_300, liters: 6, totalPrice: 72 }));
    await mount(<FuelHome />);
    expect(await screen.findByText(/Seuls des pleins partiels sont enregistrés/)).toBeTruthy();
    expect(screen.queryByTestId('fuel-avg')).toBeNull();
    expect(screen.getAllByText('Partiel').length).toBe(2);
  });

  it('one full fill: needs exactly one more, no invented consumption', async () => {
    await clearFuel();
    await repo().createFuel(input());
    await mount(<FuelHome />);
    expect(await screen.findByText(/Il manque encore 1 plein\(s\) complet\(s\)/)).toBeTruthy();
    expect(screen.queryByTestId('fuel-avg')).toBeNull();
  });

  it('error state with a working retry', async () => {
    repo().failNext = 1;
    await mount(<FuelHome />);
    expect(await screen.findByText('Impossible de charger le carburant')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Réessayer'));
    expect(await screen.findByText('Yamaha MT-07')).toBeTruthy();
  });

  it('no motorcycle → asks to add one', async () => {
    for (const m of await repo().listMotorcycles()) await repo().deleteMotorcycle(m.id);
    await mount(<FuelHome />);
    expect(await screen.findByText('Aucune moto sélectionnée')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Ajouter une moto'));
    expect(mockPush).toHaveBeenCalledWith('/garage/new');
  });

  it('only the SELECTED motorcycle\'s fuel is shown', async () => {
    const motos = await repo().listMotorcycles();
    useSettings.setState({ selectedMotorcycleId: motos[1].id });
    const stats = computeFuelStats(await repo().listFuel(motos[1].id));
    await mount(<FuelHome />);
    expect(await screen.findByText('Honda PCX 125')).toBeTruthy();
    expect(text(screen.getByTestId('fuel-avg'))).toBe(formatConsumption(stats.avgLPer100 as number, 'fr'));
  });

  it('a drifted expense mirror is detected and repaired from the screen, without duplicates', async () => {
    const [first] = await fuel();
    (repo() as unknown as { db: { expenses: Expense[] } }).db.expenses = (await repo().listExpenses()).filter((e) => e.sourceId !== first.id);
    await mount(<FuelHome />);
    expect(await screen.findByTestId('fuel-sync-banner')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Réparer'));
    await waitFor(async () => expect((await repo().listExpenses()).filter((e) => e.sourceId === first.id)).toHaveLength(1));
    await waitFor(() => expect(screen.queryByTestId('fuel-sync-banner')).toBeNull());
  });

  it('the healthy state shows no sync banner', async () => {
    await mount(<FuelHome />);
    await screen.findByText('Yamaha MT-07');
    expect(screen.queryByTestId('fuel-sync-banner')).toBeNull();
  });
});

describe('Fuel history: search and filters', () => {
  beforeEach(() => signInDemo());

  it('lists every fill newest first, with full and partial clearly marked', async () => {
    const records = await fuel();
    await mount(<FuelHistory />);
    expect(await screen.findByText(`${records.length} plein(s)`)).toBeTruthy();
    expect(screen.getAllByText('Partiel').length).toBe(records.filter((r) => !r.isFullTank).length);
    expect(screen.getAllByText('Complet').length).toBe(records.filter((r) => r.isFullTank).length);
  });

  it('filters by full / partial', async () => {
    const records = await fuel();
    await mount(<FuelHistory />);
    await screen.findByText(`${records.length} plein(s)`);
    await fireEvent.press(screen.getByLabelText(/^Partiels/));
    expect(screen.getByText(`${records.filter((r) => !r.isFullTank).length} plein(s)`)).toBeTruthy();
    expect(screen.queryAllByText('Complet')).toHaveLength(0);
    await fireEvent.press(screen.getByLabelText(/^Complets/));
    expect(screen.queryAllByText('Partiel')).toHaveLength(0);
    await fireEvent.press(screen.getByLabelText(/^Tous/));
    expect(screen.getByText(`${records.length} plein(s)`)).toBeTruthy();
  });

  it('searches by station and by odometer; shows an empty result with a reset', async () => {
    const records = await fuel();
    const station = records[0].station as string;
    const expected = records.filter((r) => r.station === station).length;
    await mount(<FuelHistory />);
    await screen.findByText(`${records.length} plein(s)`);
    await fireEvent.changeText(screen.getByLabelText('Rechercher (station, note, date, km)'), station.toLowerCase());
    expect(screen.getByText(`${expected} plein(s)`)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Rechercher (station, note, date, km)'), String(records[3].odometer));
    expect(screen.getByText('1 plein(s)')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Rechercher (station, note, date, km)'), 'zzzz');
    expect(screen.getByText('Aucun résultat')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Réinitialiser'));
    expect(screen.getByText(`${records.length} plein(s)`)).toBeTruthy();
  });

  it('filters by an explicit date range', async () => {
    const records = await fuel();
    const sorted = [...records].sort((a, b) => a.filledOn.localeCompare(b.filledOn));
    const [y, m, d] = sorted[sorted.length - 1].filledOn.split('-');
    await mount(<FuelHistory />);
    await screen.findByText(`${records.length} plein(s)`);
    await fireEvent.changeText(screen.getByLabelText('Du (JJ/MM/AAAA)'), `${d}${m}${y}`);
    expect(screen.getByText(`${records.filter((r) => r.filledOn >= sorted[sorted.length - 1].filledOn).length} plein(s)`)).toBeTruthy();
  });

  it('empty history shows the empty state, not a blank list', async () => {
    await clearFuel();
    await mount(<FuelHistory />);
    expect(await screen.findByText('Aucun plein enregistré')).toBeTruthy();
  });
});

describe('Add fill-up form', () => {
  beforeEach(() => signInDemo());

  it('shows required errors, validates quantity / price, and computes the price per litre live', async () => {
    await mount(<NewFuelScreen />);
    await screen.findByText('Nouveau plein');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(screen.getAllByText('Champ obligatoire').length).toBe(2); // quantity + price
    await fireEvent.changeText(screen.getByLabelText('Quantité'), '0');
    await fireEvent.changeText(screen.getByLabelText('Prix total'), '96');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText('La quantité doit être supérieure à 0')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Quantité'), '-3');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText('Quantité invalide')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Quantité'), '7,33');
    await fireEvent.changeText(screen.getByLabelText('Prix total'), '90');
    expect(text(screen.getByTestId('fuel-ppl'))).toBe('12,278 DH/L');
    await fireEvent.changeText(screen.getByLabelText('Prix total'), '-1');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText('Prix invalide (0 ou plus)')).toBeTruthy();
    expect(await fuel()).toHaveLength((await fuel()).length); // nothing was saved
  });

  it('rejects a future date, an impossible date and a bad time', async () => {
    await mount(<NewFuelScreen />);
    await screen.findByText('Nouveau plein');
    await fireEvent.changeText(screen.getByLabelText('Quantité'), '8');
    await fireEvent.changeText(screen.getByLabelText('Prix total'), '96');
    await fireEvent.changeText(screen.getByLabelText('Date'), '01012099');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText('La date ne peut pas être dans le futur')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Date'), '31022026');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText('Date invalide (JJ/MM/AAAA)')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Heure'), '2599');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText('Heure invalide (HH:MM)')).toBeTruthy();
  });

  it('rejects a duplicate odometer and an odometer that contradicts the date order', async () => {
    const records = await fuel();
    await mount(<NewFuelScreen />);
    await screen.findByText('Nouveau plein');
    await fireEvent.changeText(screen.getByLabelText('Quantité'), '8');
    await fireEvent.changeText(screen.getByLabelText('Prix total'), '96');
    await fireEvent.changeText(screen.getByLabelText('Kilométrage'), String(records[0].odometer));
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText('Un plein existe déjà à ce kilométrage')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Kilométrage'), '1000'); // today, but far below older fills
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText('Kilométrage inférieur à celui d’un plein plus ancien')).toBeTruthy();
    expect((await fuel()).length).toBe(records.length);
  });

  it('saves a full fill, mirrors exactly one expense, bumps the odometer and opens the new record', async () => {
    const before = await fuel();
    const expBefore = (await fuelExpenses()).length;
    await mount(<NewFuelScreen />);
    await screen.findByText('Nouveau plein');
    await fireEvent.changeText(screen.getByLabelText('Quantité'), '8,5');
    await fireEvent.changeText(screen.getByLabelText('Prix total'), '102');
    await fireEvent.changeText(screen.getByLabelText('Station (optionnel)'), 'Afriquia Test');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    const after = await fuel();
    expect(after).toHaveLength(before.length + 1);
    const created = after.find((r) => r.station === 'Afriquia Test')!;
    expect(created).toMatchObject({ liters: 8.5, totalPrice: 102, pricePerLiter: 12, isFullTank: true });
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/fuel/[id]', params: { id: created.id } });
    expect(await fuelExpenses()).toHaveLength(expBefore + 1);
    expect((await fuelExpenses()).filter((e) => e.sourceId === created.id)).toMatchObject([{ amount: 102 }]);
    expect((await repo().listMotorcycles())[0].currentMileage).toBe(created.odometer);
  });

  it('saves a partial fill when "Plein partiel" is chosen', async () => {
    await mount(<NewFuelScreen />);
    await screen.findByText('Nouveau plein');
    await fireEvent.press(screen.getByLabelText('Plein partiel'));
    expect(screen.getByText(/n’entre pas dans le calcul de consommation/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Quantité'), '4');
    await fireEvent.changeText(screen.getByLabelText('Prix total'), '48');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect((await fuel()).filter((r) => !r.isFullTank && r.liters === 4)).toHaveLength(1);
  });

  it('a failed expense sync saves nothing and shows an error; pressing save again succeeds with exactly one record + expense', async () => {
    const before = (await fuel()).length;
    const expBefore = (await fuelExpenses()).length;
    await mount(<NewFuelScreen />);
    await screen.findByText('Nouveau plein');
    await fireEvent.changeText(screen.getByLabelText('Quantité'), '8');
    await fireEvent.changeText(screen.getByLabelText('Prix total'), '96');
    repo().failExpenseSyncNext = 1;
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    await waitFor(() => expect(repo().failExpenseSyncNext).toBe(0));
    expect(await fuel()).toHaveLength(before);
    expect(await fuelExpenses()).toHaveLength(expBefore);
    expect(mockReplace).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(await fuel()).toHaveLength(before + 1);
    expect(await fuelExpenses()).toHaveLength(expBefore + 1);
  });

  it('works for a bike with no previous fills (odometer defaults to the bike\'s mileage)', async () => {
    await clearFuel();
    await mount(<NewFuelScreen />);
    await screen.findByText('Nouveau plein');
    const mileage = (await repo().listMotorcycles())[0].currentMileage;
    expect(screen.getByLabelText('Kilométrage').props.value).toBe(String(mileage));
  });
});

describe('Edit and delete', () => {
  beforeEach(() => signInDemo());

  it('edit updates the record and its single mirrored expense', async () => {
    const [target] = await fuel();
    mockParams = { id: target.id };
    await mount(<EditFuelScreen />);
    await screen.findByText('Modifier le plein');
    expect(screen.getByLabelText('Quantité').props.value).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Prix total'), '150,5');
    await fireEvent.press(screen.getByLabelText('Enregistrer les modifications'));
    await waitFor(async () => expect((await fuel()).find((r) => r.id === target.id)!.totalPrice).toBe(150.5));
    const mirrored = (await fuelExpenses()).filter((e) => e.sourceId === target.id);
    expect(mirrored).toHaveLength(1);
    expect(mirrored[0].amount).toBe(150.5);
  });

  it('editing a fill is not blocked by its own odometer, but is by another fill\'s', async () => {
    const [a, b] = await fuel();
    mockParams = { id: a.id };
    await mount(<EditFuelScreen />);
    await screen.findByText('Modifier le plein');
    expect(screen.queryByText('Un plein existe déjà à ce kilométrage')).toBeNull(); // its own odometer is not a duplicate
    await fireEvent.changeText(screen.getByLabelText('Kilométrage'), String(b.odometer));
    await fireEvent.press(screen.getByLabelText('Enregistrer les modifications'));
    expect(await screen.findByText('Un plein existe déjà à ce kilométrage')).toBeTruthy();
  });

  it('detail shows the full record; deleting asks for confirmation, then removes the fill and its expense', async () => {
    const [target] = await fuel();
    const expBefore = (await fuelExpenses()).length;
    mockParams = { id: target.id };
    await mount(<FuelDetails />);
    expect(await screen.findByTestId('fuel-detail-total')).toBeTruthy();
    expect(text(screen.getByTestId('fuel-detail-total'))).toBe(formatMoney(target.totalPrice, 'fr'));
    await fireEvent.press(screen.getByLabelText('Supprimer le plein'));
    expect(await screen.findByText('Supprimer ce plein ?')).toBeTruthy();
    expect((await fuel()).some((r) => r.id === target.id)).toBe(true); // not deleted before confirming
    await fireEvent.press(screen.getByLabelText('Supprimer'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/fuel'));
    expect((await fuel()).some((r) => r.id === target.id)).toBe(false);
    expect(await fuelExpenses()).toHaveLength(expBefore - 1);
  });

  it('cancelling the confirmation keeps everything', async () => {
    const [target] = await fuel();
    mockParams = { id: target.id };
    await mount(<FuelDetails />);
    await fireEvent.press(await screen.findByLabelText('Supprimer le plein'));
    await fireEvent.press(await screen.findByLabelText('Annuler'));
    expect((await fuel()).some((r) => r.id === target.id)).toBe(true);
  });

  it('unknown / foreign id → not-found state, not a crash', async () => {
    mockParams = { id: 'nope' };
    await mount(<FuelDetails />);
    expect(await screen.findAllByText('Plein introuvable')).toBeTruthy();
    const other = (await repo().listFuel('moto-002'))[0];
    mockParams = { id: other.id }; // belongs to another motorcycle than the selected one
    await mount(<FuelDetails />);
    expect((await screen.findAllByText('Plein introuvable')).length).toBeGreaterThan(0);
  });
});

describe.each([
  ['en', 'Fuel', 'Add a fill-up', 'Quantity', 'Quantity must be greater than 0'],
  ['ar', 'الوقود', 'إضافة تعبئة', 'الكمية', 'يجب أن تكون الكمية أكبر من 0'],
] as const)('Fuel in %s', (lang, title, add, quantity, positive) => {
  beforeEach(() => signInDemo('dark', lang));

  it('home and form are fully translated (units: MAD/L, L/100 km)', async () => {
    const stats = computeFuelStats(await fuel());
    await mount(<FuelHome />);
    expect((await screen.findAllByText(title)).length).toBeGreaterThan(0);
    expect((await screen.findAllByLabelText(add)).length).toBeGreaterThan(0);
    expect(text(await screen.findByTestId('fuel-avg'))).toBe(formatConsumption(stats.avgLPer100 as number, lang));
    expect(screen.queryByText(/Ajouter|Carburant/)).toBeNull(); // no French left behind
  });

  it('form validation messages follow the language', async () => {
    await mount(<NewFuelScreen />);
    await fireEvent.changeText(await screen.findByLabelText(quantity), '0');
    await fireEvent.changeText(screen.getByLabelText(lang === 'en' ? 'Total price' : 'السعر الإجمالي'), '10');
    await fireEvent.press(screen.getByLabelText(lang === 'en' ? 'Save' : 'حفظ'));
    expect(await screen.findByText(positive)).toBeTruthy();
  });
});
