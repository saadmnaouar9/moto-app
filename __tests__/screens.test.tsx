import '@/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getRepository, resetDemoRepository } from '@/data';
import { Dashboard } from '@/features/dashboard/Dashboard';
import GarageScreen from '@/app/garage';
import { useAuth } from '@/store/auth';
import { useSettings } from '@/store/settings';
import { ThemeProvider } from '@/theme/ThemeProvider';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  Stack: { Screen: () => null },
}));

function mount(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(<QueryClientProvider client={qc}><SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><ThemeProvider>{ui}</ThemeProvider></SafeAreaProvider></QueryClientProvider>);
}
function signInDemo() {
  resetDemoRepository();
  useAuth.setState({ status: 'signedIn', mode: 'demo', user: { id: 'demo-user', email: 'demo@motocare.app', displayName: 'Amine Benali' } } as never);
  useSettings.setState({ selectedMotorcycleId: null });
}
async function deleteAllBikes() {
  const repo = getRepository();
  for (const m of await repo.listMotorcycles()) await repo.deleteMotorcycle(m.id);
}

describe.each(['dark', 'light'] as const)('Dashboard screen (%s theme)', (theme) => {
  beforeEach(() => { signInDemo(); useSettings.setState({ themePreference: theme }); mockPush.mockClear(); });

  it('renders every section from the bike\'s records', async () => {
    await mount(<Dashboard />);
    expect(await screen.findByText('Yamaha MT-07')).toBeTruthy();
    for (const s of ['Autonomie estimée', 'Prochain entretien', 'Dépenses du mois', 'Consommation', 'Activité récente', 'Actions rapides']) {
      expect(screen.getByText(s)).toBeTruthy();
    }
    expect(screen.getByText('Données de démonstration')).toBeTruthy();
  });

  it('quick actions: fuel, maintenance, expense and trip are all live (no placeholders left)', async () => {
    await mount(<Dashboard />);
    await screen.findByText('Actions rapides');
    expect(screen.queryAllByText('Bientôt')).toHaveLength(0);
    await fireEvent.press(screen.getByLabelText('Dépense'));
    expect(mockPush).toHaveBeenCalledWith('/expense/new');
    await fireEvent.press(screen.getByLabelText('Entretien'));
    expect(mockPush).toHaveBeenCalledWith('/service/new');
    await fireEvent.press(screen.getByLabelText('Plein'));
    expect(mockPush).toHaveBeenCalledWith('/fuel/new');
    await fireEvent.press(screen.getByLabelText('Trajet'));
    expect(mockPush).toHaveBeenCalledWith('/trip/track');
  });

  it('shows a welcome empty state with a working call to action when there is no bike', async () => {
    await deleteAllBikes();
    await mount(<Dashboard />);
    expect(await screen.findByText('Bienvenue sur MotoCare')).toBeTruthy();
    expect(screen.queryByText('Autonomie estimée')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Ajouter une moto'));
    expect(mockPush).toHaveBeenCalledWith('/garage/new');
  });

  it('shows an error state with retry when loading fails', async () => {
    (getRepository() as unknown as { failNext: number }).failNext = 1;
    await mount(<Dashboard />);
    expect(await screen.findByText('Impossible de charger le tableau de bord')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Réessayer'));
    expect(await screen.findByText('Yamaha MT-07')).toBeTruthy();
  });
});

describe.each(['dark', 'light'] as const)('Garage list screen (%s theme)', (theme) => {
  beforeEach(() => { signInDemo(); useSettings.setState({ themePreference: theme }); });

  it('lists the bikes and marks the selected one', async () => {
    await mount(<GarageScreen />);
    expect(await screen.findByLabelText(/^Yamaha MT-07/)).toBeTruthy();
    expect(screen.getByLabelText(/^Honda PCX 125/)).toBeTruthy();
    expect(screen.getAllByLabelText('Sélectionnée')).toHaveLength(1);
  });

  it('shows a complete empty state when the garage is empty', async () => {
    await deleteAllBikes();
    await mount(<GarageScreen />);
    expect(await screen.findByText('Votre garage est vide')).toBeTruthy();
    expect(screen.getByLabelText('Ajouter une moto')).toBeTruthy();
  });
});
