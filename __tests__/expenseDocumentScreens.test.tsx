import '@/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import i18n from 'i18next';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ExpenseDetails from '@/app/expense/[id]';
import EditExpenseScreen from '@/app/expense/[id]/edit';
import ExpenseHistory from '@/app/expense/history';
import NewExpenseScreen from '@/app/expense/new';
import DocumentDetails from '@/app/documents/[id]';
import DocumentsScreen from '@/app/documents';
import NewDocumentScreen from '@/app/documents/new';
import { getRepository, resetDemoRepository } from '@/data';
import type { DemoRepository } from '@/data/demo/demoRepository';
import { toISODate } from '@/domain/dates';
import { summarizePeriod } from '@/domain/expenses';
import { Dashboard } from '@/features/dashboard/Dashboard';
import { ExpensesHome } from '@/features/expenses/ExpensesHome';
import { formatMoney } from '@/lib/format';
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
const mockPick = jest.fn();
jest.mock('expo-document-picker', () => ({ getDocumentAsync: (...a: unknown[]) => mockPick(...a) }));
const mockOpen = jest.fn();
jest.mock('expo-web-browser', () => ({ openBrowserAsync: (...a: unknown[]) => mockOpen(...a) }));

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
  mockPush.mockClear(); mockReplace.mockClear(); mockPick.mockReset(); mockOpen.mockClear();
  mockParams = {};
}
const repo = () => getRepository() as unknown as DemoRepository;
const today = () => toISODate(new Date());
const text = (el: { props: { children?: unknown } }) => (Array.isArray(el.props.children) ? el.props.children.join('') : String(el.props.children));
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, ...new Array(40).fill(0)]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(40).fill(0)]);
const EXE = new Uint8Array([0x4d, 0x5a, ...new Array(40).fill(0)]);
function pickReturns(bytes: Uint8Array, name: string, mimeType: string, size = bytes.length) {
  mockPick.mockResolvedValue({ canceled: false, assets: [{ uri: `file:///cache/${name}`, name, mimeType, size }] });
  (globalThis as unknown as { fetch: unknown }).fetch = jest.fn(async () => ({ arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }));
}

afterAll(() => { void i18n.changeLanguage('fr'); useSettings.setState({ language: 'fr' }); });

describe.each(['dark', 'light'] as const)('Expenses home (%s theme)', (theme) => {
  beforeEach(() => signInDemo(theme));

  it('shows the real monthly total, a breakdown that adds up, the trend and the automatic/manual split', async () => {
    const list = await repo().listExpenses();
    const s = summarizePeriod(list, 'month', today());
    await mount(<ExpensesHome />);
    expect(await screen.findByText('Total du mois')).toBeTruthy();
    expect(text(screen.getByTestId('expenses-total'))).toBe(formatMoney(s.total, 'fr'));
    expect(screen.getByTestId('expenses-breakdown')).toBeTruthy();
    expect(screen.getByText('Évolution sur 6 mois')).toBeTruthy();
    expect(screen.getAllByText('Automatique').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Manuelle').length).toBeGreaterThan(0);
  });

  it('switches period (month / year / all) and the totals follow the data', async () => {
    const list = await repo().listExpenses();
    await mount(<ExpensesHome />);
    await screen.findByText('Total du mois');
    await fireEvent.press(screen.getByText('Tout'));
    expect(text(screen.getByTestId('expenses-total'))).toBe(formatMoney(summarizePeriod(list, 'all', today()).total, 'fr'));
    await fireEvent.press(screen.getByText('Cette année'));
    expect(text(screen.getByTestId('expenses-total'))).toBe(formatMoney(summarizePeriod(list, 'year', today()).total, 'fr'));
  });

  it('scope toggle narrows every figure to the selected motorcycle', async () => {
    const list = (await repo().listExpenses()).filter((e) => e.motorcycleId === 'moto-001');
    await mount(<ExpensesHome />);
    await screen.findByText('Total du mois');
    await fireEvent.press(screen.getByText('MT-07 uniquement'));
    expect(text(screen.getByTestId('expenses-total'))).toBe(formatMoney(summarizePeriod(list, 'month', today()).total, 'fr'));
  });

  it('empty state with a working call to action when nothing was ever spent', async () => {
    for (const m of await repo().listMotorcycles()) await repo().deleteMotorcycle(m.id);
    for (const e of await repo().listExpenses()) await repo().deleteExpense(e.id);
    await mount(<ExpensesHome />);
    expect(await screen.findByText('Aucune dépense')).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText('Ajouter une dépense')[0]);
    expect(mockPush).toHaveBeenCalledWith('/expense/new');
  });

  it('error state offers a retry that recovers', async () => {
    repo().failNext = 2;
    await mount(<ExpensesHome />);
    expect(await screen.findByText('Impossible de charger les dépenses')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Réessayer'));
    expect(await screen.findByText('Total du mois')).toBeTruthy();
  });

  it('links to history, documents and CSV export', async () => {
    await mount(<ExpensesHome />);
    await screen.findByText('Total du mois');
    await fireEvent.press(screen.getByLabelText(/^Historique et recherche/));
    expect(mockPush).toHaveBeenCalledWith('/expense/history');
    await fireEvent.press(screen.getByLabelText(/^Documents/));
    expect(mockPush).toHaveBeenCalledWith('/documents');
    expect(screen.getByLabelText(/^Exporter en CSV/)).toBeTruthy();
  });
});

describe('Expense history: search and filters', () => {
  beforeEach(() => signInDemo());

  it('filters by category, type, text and amount, with a live total', async () => {
    const all = await repo().listExpenses();
    await mount(<ExpenseHistory />);
    expect(await screen.findByText(`${all.length} résultat(s)`)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Assurance'));
    const ins = all.filter((e) => e.category === 'insurance');
    expect(await screen.findByText(`${ins.length} résultat(s)`)).toBeTruthy();
    expect(text(screen.getByTestId('expenses-results-total'))).toContain(formatMoney(ins.reduce((s, e) => s + e.amount, 0), 'fr'));
    await fireEvent.press(screen.getByLabelText('Assurance')); // toggle off
    await fireEvent.press(screen.getByLabelText('Automatique'));
    expect(await screen.findByText(`${all.filter((e) => e.sourceTable).length} résultat(s)`)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Manuelle'));
    const manual = all.filter((e) => !e.sourceTable);
    expect(await screen.findByText(`${manual.length} résultat(s)`)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Montant min.'), '500');
    expect(await screen.findByText(`${manual.filter((e) => e.amount >= 500).length} résultat(s)`)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Montant min.'), '');
    await fireEvent.changeText(screen.getByLabelText('Rechercher (description, catégorie, date, montant)'), 'parking');
    expect(await screen.findByText('1 résultat(s)')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Rechercher (description, catégorie, date, montant)'), 'zzzz');
    expect(await screen.findByText('Aucun résultat')).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText('Réinitialiser les filtres')[0]);
    expect(await screen.findByText(`${all.length} résultat(s)`)).toBeTruthy();
  });

  it('date range is inclusive and an impossible date is flagged', async () => {
    const all = await repo().listExpenses();
    const some = all[Math.floor(all.length / 2)];
    const [y, m, d] = some.spentOn.split('-');
    await mount(<ExpenseHistory />);
    await screen.findByText(`${all.length} résultat(s)`);
    await fireEvent.changeText(screen.getByLabelText('Du'), `${d}${m}${y}`);
    await fireEvent.changeText(screen.getByLabelText('Au'), `${d}${m}${y}`);
    expect(await screen.findByText(`${all.filter((e) => e.spentOn === some.spentOn).length} résultat(s)`)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Du'), '31022026');
    expect(await screen.findByText('Date invalide (JJ/MM/AAAA)')).toBeTruthy();
  });
});

describe('Add / edit expense form', () => {
  beforeEach(() => signInDemo());

  it('validates amount and date, then creates a manual expense that shows up in the totals', async () => {
    const before = (await repo().listExpenses()).length;
    await mount(<NewExpenseScreen />);
    await screen.findByText('Nouvelle dépense');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText('Champ obligatoire')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Montant'), '0');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText('Le montant doit être supérieur à 0')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Montant'), '250,5');
    await fireEvent.changeText(screen.getByLabelText('Date'), '01012099');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText('La date ne peut pas être dans le futur')).toBeTruthy();
    expect((await repo().listExpenses()).length).toBe(before); // nothing saved yet
    const [y, m, d] = today().split('-');
    await fireEvent.changeText(screen.getByLabelText('Date'), `${d}${m}${y}`);
    await fireEvent.press(screen.getByLabelText('Accessoires'));
    await fireEvent.changeText(screen.getByLabelText('Description'), 'Top case');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    await waitFor(async () => expect((await repo().listExpenses()).length).toBe(before + 1));
    const created = (await repo().listExpenses()).find((e) => e.description === 'Top case')!;
    expect(created).toMatchObject({ category: 'accessories', amount: 250.5, spentOn: today(), motorcycleId: 'moto-001', sourceTable: null });
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/expense/[id]', params: { id: created.id } });
  });

  it('fuel and maintenance cannot be picked as a manual category', async () => {
    await mount(<NewExpenseScreen />);
    await screen.findByText('Nouvelle dépense');
    expect(screen.queryByLabelText('Carburant')).toBeNull();
    expect(screen.queryByLabelText('Entretien')).toBeNull();
    for (const c of ['Réparations', 'Assurance', 'Immatriculation', 'Équipement', 'Accessoires', 'Autres']) expect(screen.getByLabelText(c)).toBeTruthy();
  });

  it('edits a manual expense', async () => {
    const e = (await repo().listExpenses()).find((x) => !x.sourceTable)!;
    mockParams = { id: e.id };
    await mount(<EditExpenseScreen />);
    await screen.findByText('Modifier la dépense');
    await fireEvent.changeText(screen.getByLabelText('Montant'), '777');
    await fireEvent.press(screen.getByLabelText('Enregistrer les modifications'));
    await waitFor(async () => expect((await repo().listExpenses()).find((x) => x.id === e.id)?.amount).toBe(777));
  });

  it('refuses to edit an automatic expense (it follows its source record)', async () => {
    const auto = (await repo().listExpenses()).find((x) => x.sourceTable === 'fuel_records')!;
    mockParams = { id: auto.id };
    await mount(<EditExpenseScreen />);
    expect(await screen.findAllByText('Dépense automatique')).toBeTruthy();
    expect(screen.queryByLabelText('Enregistrer les modifications')).toBeNull();
  });
});

describe('Expense details', () => {
  beforeEach(() => signInDemo());

  it('manual: shows details, can be deleted after confirmation, totals update', async () => {
    const e = (await repo().listExpenses()).find((x) => !x.sourceTable)!;
    mockParams = { id: e.id };
    await mount(<ExpenseDetails />);
    expect(await screen.findByTestId('expense-detail-amount')).toBeTruthy();
    expect(text(screen.getByTestId('expense-detail-amount'))).toBe(formatMoney(e.amount, 'fr'));
    await fireEvent.press(screen.getByLabelText('Supprimer'));
    expect(await screen.findByText('Supprimer cette dépense ?')).toBeTruthy();
    expect((await repo().listExpenses()).some((x) => x.id === e.id)).toBe(true); // not yet
    await fireEvent.press(screen.getByLabelText('Annuler'));
    expect((await repo().listExpenses()).some((x) => x.id === e.id)).toBe(true);
    await fireEvent.press(screen.getByLabelText('Supprimer'));
    await fireEvent.press(screen.getAllByLabelText('Supprimer').at(-1)!);
    await waitFor(async () => expect((await repo().listExpenses()).some((x) => x.id === e.id)).toBe(false));
    expect(mockReplace).toHaveBeenCalledWith('/expenses');
  });

  it('automatic: clearly marked, read-only, and links to its source record', async () => {
    const auto = (await repo().listExpenses()).find((x) => x.sourceTable === 'fuel_records')!;
    mockParams = { id: auto.id };
    await mount(<ExpenseDetails />);
    expect(await screen.findByTestId('expense-automatic-note')).toBeTruthy();
    expect(screen.queryByLabelText('Supprimer')).toBeNull();
    expect(screen.queryByLabelText('Modifier')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Ouvrir le plein'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/fuel/[id]', params: { id: auto.sourceId } });
    expect((await repo().listExpenses()).some((x) => x.id === auto.id)).toBe(true);
  });

  it('opening the source of another bike automatic expense switches to that bike first (so the record is found)', async () => {
    const auto = (await repo().listExpenses()).find((x) => x.sourceTable === 'fuel_records' && x.motorcycleId === 'moto-002')!;
    mockParams = { id: auto.id };
    await mount(<ExpenseDetails />);
    await screen.findByTestId('expense-automatic-note');
    expect(useSettings.getState().selectedMotorcycleId).not.toBe('moto-002');
    await fireEvent.press(screen.getByLabelText('Ouvrir le plein'));
    expect(useSettings.getState().selectedMotorcycleId).toBe('moto-002');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/fuel/[id]', params: { id: auto.sourceId } });
  });

  it('unknown id shows a not-found state', async () => {
    mockParams = { id: 'nope' };
    await mount(<ExpenseDetails />);
    expect((await screen.findAllByText('Dépense introuvable')).length).toBeGreaterThan(0);
  });
});

describe.each(['dark', 'light'] as const)('Documents vault (%s theme)', (theme) => {
  beforeEach(() => signInDemo(theme));

  it('lists documents most urgent first with status badges and a summary', async () => {
    await mount(<DocumentsScreen />);
    expect(await screen.findByTestId('documents-summary')).toBeTruthy();
    expect(screen.getAllByText(/Expiré depuis \d+ j/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Expire dans \d+ j/).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Valide').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Sans date d’expiration').length).toBeGreaterThan(0);
    const docs = await repo().listDocuments();
    expect((await screen.findAllByText(`${docs.length} document(s)`)).length).toBeGreaterThan(0);
  });

  it('filters by status and text; clears', async () => {
    const docs = await repo().listDocuments();
    await mount(<DocumentsScreen />);
    await screen.findByTestId('documents-summary');
    await fireEvent.press(screen.getByLabelText(/^Expiré/));
    const expired = docs.filter((d) => d.expiresOn && d.expiresOn < today()).length;
    expect((await screen.findAllByText(`${expired} document(s)`)).length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByLabelText(/^Tous statuts/));
    await fireEvent.changeText(screen.getByLabelText('Rechercher (titre, notes, catégorie)'), 'zzzz');
    expect(await screen.findByText('Aucun résultat')).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText('Réinitialiser les filtres')[0]);
    expect((await screen.findAllByText(`${docs.length} document(s)`)).length).toBeGreaterThan(0);
  });

  it('the default warning period is user-configurable and persisted in settings', async () => {
    await mount(<DocumentsScreen />);
    await screen.findByTestId('documents-warning-settings');
    await fireEvent.press(screen.getAllByLabelText('60 j').at(-1)!);
    expect(useSettings.getState().documentWarningDays).toBe(60);
    useSettings.setState({ documentWarningDays: 30 });
  });

  it('empty state when there are no documents', async () => {
    for (const d of await repo().listDocuments()) await repo().deleteDocument(d.id);
    await mount(<DocumentsScreen />);
    expect(await screen.findByText('Aucun document')).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText('Ajouter un document')[0]);
    expect(mockPush).toHaveBeenCalledWith('/documents/new');
  });

  it('error state offers a retry that recovers', async () => {
    repo().failNext = 3;
    await mount(<DocumentsScreen />);
    expect(await screen.findByText('Impossible de charger les documents')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Réessayer'));
    expect(await screen.findByTestId('documents-summary')).toBeTruthy();
  });
});

describe('Add document form: validation, upload, failure and recovery', () => {
  beforeEach(() => signInDemo());
  const fillAndSave = async (title = 'Assurance 2027') => {
    await fireEvent.changeText(screen.getByLabelText('Nom du document'), title);
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
  };

  it('requires a file and a name before saving', async () => {
    await mount(<NewDocumentScreen />);
    await screen.findByText('Nouveau document');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText('Champ obligatoire')).toBeTruthy();
    await fillAndSave();
    expect(await screen.findByText('Ajoutez un fichier (image ou PDF)')).toBeTruthy();
    expect((await repo().listDocuments()).some((d) => d.title === 'Assurance 2027')).toBe(false);
  });

  it('rejects a disguised executable, a wrong-type file and an oversized file with clear messages', async () => {
    await mount(<NewDocumentScreen />);
    await screen.findByText('Nouveau document');
    pickReturns(EXE, 'virus.pdf', 'application/pdf');
    await fireEvent.press(screen.getByTestId('document-pick'));
    expect(await screen.findByText(/Format non pris en charge/)).toBeTruthy();
    pickReturns(PNG, 'a.pdf', 'application/pdf');
    await fireEvent.press(screen.getByTestId('document-pick'));
    expect(await screen.findByText('Le contenu du fichier ne correspond pas à son format.')).toBeTruthy();
    pickReturns(PDF, 'big.pdf', 'application/pdf', 11 * 1024 * 1024);
    await fireEvent.press(screen.getByTestId('document-pick'));
    expect(await screen.findByText(/Fichier trop volumineux \(10 Mo maximum\)/)).toBeTruthy();
    expect(screen.queryByTestId('document-file-card')).toBeNull();
  });

  it('saves a PDF: file stored privately in the user folder, type/size from the real bytes, dates parsed', async () => {
    await mount(<NewDocumentScreen />);
    await screen.findByText('Nouveau document');
    pickReturns(PDF, 'assurance.pdf', 'application/pdf');
    await fireEvent.press(screen.getByTestId('document-pick'));
    expect(await screen.findByTestId('document-file-card')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Date d’expiration (optionnel)'), '01122027');
    await fireEvent.press(screen.getByLabelText('Assurance'));
    await fillAndSave();
    await waitFor(async () => expect((await repo().listDocuments()).some((d) => d.title === 'Assurance 2027')).toBe(true));
    const doc = (await repo().listDocuments()).find((d) => d.title === 'Assurance 2027')!;
    expect(doc).toMatchObject({ mimeType: 'application/pdf', sizeBytes: PDF.length, expiresOn: '2027-12-01', reminderDaysBefore: 30, motorcycleId: 'moto-001' });
    expect(doc.filePath.startsWith('demo-user/doc-')).toBe(true);
    expect(repo().hasFile(doc.filePath)).toBe(true);
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/documents/[id]', params: { id: doc.id } });
  });

  it('upload failure keeps the form and the picked file, creates nothing, and a retry succeeds', async () => {
    await mount(<NewDocumentScreen />);
    await screen.findByText('Nouveau document');
    pickReturns(PNG, 'photo.png', 'image/png');
    await fireEvent.press(screen.getByTestId('document-pick'));
    await screen.findByTestId('document-file-card');
    const n = (await repo().listDocuments()).length;
    repo().failUploadNext = 1;
    await fillAndSave('Photo carte');
    expect((await screen.findAllByText(/L’envoi du fichier a échoué/)).length).toBeGreaterThan(0);
    expect((await repo().listDocuments()).length).toBe(n);
    expect(repo().fileCount()).toBe(0);
    expect(screen.getByLabelText('Nom du document').props.value).toBe('Photo carte'); // nothing typed was lost
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    await waitFor(async () => expect((await repo().listDocuments()).length).toBe(n + 1));
    expect(repo().fileCount()).toBe(1);
  });

  it('expiry before issue date and an out-of-range warning period are rejected', async () => {
    await mount(<NewDocumentScreen />);
    await screen.findByText('Nouveau document');
    pickReturns(PDF, 'x.pdf', 'application/pdf');
    await fireEvent.press(screen.getByTestId('document-pick'));
    await screen.findByTestId('document-file-card');
    await fireEvent.changeText(screen.getByLabelText('Date d’émission (optionnel)'), '01062026');
    await fireEvent.changeText(screen.getByLabelText('Date d’expiration (optionnel)'), '01052026');
    await fillAndSave();
    expect(await screen.findByText('L’expiration ne peut pas précéder l’émission')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Date d’expiration (optionnel)'), '');
    await fireEvent.changeText(screen.getByLabelText('Ou un nombre de jours précis'), '400');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText('Entre 0 et 365 jours')).toBeTruthy();
  });
});

describe('Document details', () => {
  beforeEach(() => signInDemo());

  it('image document: shows a preview from a signed (demo) URL and the expiry note', async () => {
    const d = (await repo().listDocuments()).find((x) => x.mimeType === 'image/jpeg')!;
    mockParams = { id: d.id };
    await mount(<DocumentDetails />);
    expect(await screen.findByTestId('document-preview')).toBeTruthy();
    expect(screen.getByTestId('document-status-note')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Ouvrir le fichier'));
    expect(mockOpen).toHaveBeenCalled();
  });

  it('pdf document: no inline renderer, but it opens in the browser', async () => {
    const d = (await repo().listDocuments()).find((x) => x.mimeType === 'application/pdf')!;
    mockParams = { id: d.id };
    await mount(<DocumentDetails />);
    expect(await screen.findByTestId('document-pdf-card')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Ouvrir le fichier'));
    expect(mockOpen).toHaveBeenCalled();
  });

  it('delete asks for confirmation, removes the row and its file', async () => {
    const path = await repo().uploadDocumentFile({ bytes: PDF, mimeType: 'application/pdf' });
    const created = await repo().createDocument({ motorcycleId: null, categoryId: 'cat-other', title: 'À supprimer', filePath: path, mimeType: 'application/pdf', sizeBytes: PDF.length, issuedOn: null, expiresOn: null, reminderDaysBefore: 30, notes: null });
    mockParams = { id: created.id };
    await mount(<DocumentDetails />);
    await screen.findAllByText('À supprimer');
    await fireEvent.press(screen.getByLabelText('Supprimer le document'));
    expect(await screen.findByText('Supprimer ce document ?')).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText('Supprimer').at(-1)!);
    await waitFor(async () => expect((await repo().listDocuments()).some((x) => x.id === created.id)).toBe(false));
    await waitFor(() => expect(repo().hasFile(path)).toBe(false));
    expect(mockReplace).toHaveBeenCalledWith('/documents');
  });
});

describe.each(['dark', 'light'] as const)('Dashboard integration (%s theme)', (theme) => {
  beforeEach(() => signInDemo(theme));

  it('shows recent expenses, expired / expiring documents and live quick actions — real data only', async () => {
    await mount(<Dashboard />);
    expect(await screen.findByTestId('dashboard-recent-expenses')).toBeTruthy();
    expect(await screen.findByTestId('dashboard-documents')).toBeTruthy();
    expect(screen.getAllByText(/Expire dans \d+ j|Expiré depuis \d+ j/).length).toBeGreaterThan(0);
    expect(screen.queryAllByText('Bientôt')).toHaveLength(0);
    await fireEvent.press(screen.getByLabelText('Dépense'));
    expect(mockPush).toHaveBeenCalledWith('/expense/new');
  });

  it('with no documents it says so and offers to add one', async () => {
    for (const d of await repo().listDocuments()) await repo().deleteDocument(d.id);
    await mount(<Dashboard />);
    expect(await screen.findByText(/Aucun document enregistré/)).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText('Ajouter un document')[0]);
    expect(mockPush).toHaveBeenCalledWith('/documents/new');
  });
});

describe.each([['en', 'Month total'], ['ar', 'مجموع الشهر']] as const)('Localization (%s)', (lang, total) => {
  beforeEach(() => signInDemo('dark', lang));
  it('expenses render fully translated', async () => {
    await mount(<ExpensesHome />);
    expect(await screen.findByText(total)).toBeTruthy();
    expect(screen.queryByText(/^expenses\./)).toBeNull();
  });
  it('documents render fully translated', async () => {
    await mount(<DocumentsScreen />);
    expect(await screen.findByTestId('documents-summary')).toBeTruthy();
    expect(screen.queryByText(/^documents\./)).toBeNull();
  });
});
