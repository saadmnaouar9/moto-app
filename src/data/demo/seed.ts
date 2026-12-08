import { addDays, toISODate } from '@/domain/dates';
import { routeDistanceKm } from '@/domain/trips';
import type {
  DemoData, DocumentCategory, Expense, FuelRecord, MaintenanceRecord, MaintenanceSchedule, MotoDocument, Motorcycle, RoutePoint, Trip,
} from '@/domain/types';

/** Deterministic PRNG so the demo data is stable between launches (and testable). */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
const id = (prefix: string, n: number) => `${prefix}-${String(n).padStart(3, '0')}`;

export const DEMO_USER_ID = 'demo-user';

/** Moroccan pump prices drift around ~11–13 MAD/L; stations are real-world brand names. */
const STATIONS = ['Afriquia', 'Total', 'Shell', 'Winxo', 'Petrom'];

/**
 * Builds a realistic garage relative to `today`, so overdue / upcoming / expiring states
 * always exist whenever the demo is opened. Pure: same `today` => same data.
 */
export function buildDemoData(today: Date = new Date()): DemoData {
  const now = toISODate(today);
  const rand = rng(20261207);

  const motorcycles: Motorcycle[] = [
    {
      id: 'moto-001', brand: 'Yamaha', model: 'MT-07', year: 2021, engineCc: 689,
      registrationNumber: '48213-B-6', currentMileage: 0, purchaseDate: addDays(now, -900),
      tankCapacityL: 14, avgConsumptionL100: 4.6, photoPath: null,
      notes: 'Échappement d’origine conservé. Pneus Michelin Road 6.',
    },
    {
      id: 'moto-002', brand: 'Honda', model: 'PCX 125', year: 2019, engineCc: 125,
      registrationNumber: '7731-A-26', currentMileage: 0, purchaseDate: addDays(now, -1500),
      tankCapacityL: 8, avgConsumptionL100: 2.4, photoPath: null,
      notes: null,
    },
  ];

  // ---- fuel ----
  const fuelRecords: FuelRecord[] = [];
  const makeFuel = (motoIdx: number, count: number, startOdo: number, kmPerFill: number, litersPerFill: number, spanDays: number) => {
    let odo = startOdo;
    for (let i = 0; i < count; i++) {
      const daysAgo = Math.round(((count - 1 - i) * spanDays) / count) + 2; // newest fill: 2 days ago
      const km = kmPerFill * (0.85 + rand() * 0.3);
      odo += Math.round(km);
      const liters = round(litersPerFill * (0.9 + rand() * 0.2), 2);
      const price = round(11.2 + (i / count) * 1.4 + (rand() - 0.5) * 0.5, 2);
      const full = i % 6 !== 4; // an occasional partial refill
      fuelRecords.push({
        id: id(`fuel-${motoIdx + 1}`, i + 1), motorcycleId: motorcycles[motoIdx].id,
        filledOn: addDays(now, -daysAgo), odometer: odo, liters, totalPrice: round(liters * price, 2),
        pricePerLiter: round((liters * price) / liters, 3), isFullTank: full,
        station: STATIONS[Math.floor(rand() * STATIONS.length)],
        notes: null, filledTime: null, receiptPath: null,
      });
    }
    return odo;
  };
  const mt07Odo = makeFuel(0, 16, 21_480, 250, 11.6, 240);
  const pcxOdo = makeFuel(1, 10, 33_900, 160, 3.9, 200);
  motorcycles[0].currentMileage = mt07Odo + 40;
  motorcycles[1].currentMileage = pcxOdo + 25;

  // ---- maintenance ----
  const m1 = motorcycles[0];
  const m2 = motorcycles[1];
  const rec = (n: number, o: Omit<MaintenanceRecord, 'id' | 'receiptPath' | 'notes' | 'scheduleId' | 'provider' | 'nextDueMileage' | 'nextDueOn'> & Partial<MaintenanceRecord>): MaintenanceRecord => ({
    id: id('mnt', n), scheduleId: null, receiptPath: null, notes: null, provider: null, nextDueMileage: null, nextDueOn: null, ...o,
  });
  const maintenanceRecords: MaintenanceRecord[] = [
    rec(1, { motorcycleId: m1.id, serviceType: 'oil_change', title: 'Vidange moteur 10W-40', performedOn: addDays(now, -170), mileage: m1.currentMileage - 4_300, cost: 420, notes: 'Huile Motul 7100 + filtre.', provider: 'Garage Moto Maarif', scheduleId: 'sch-001' }),
    rec(2, { motorcycleId: m1.id, serviceType: 'oil_filter', title: 'Filtre à huile', performedOn: addDays(now, -170), mileage: m1.currentMileage - 4_300, cost: 90, scheduleId: 'sch-002' }),
    rec(3, { motorcycleId: m1.id, serviceType: 'chain', title: 'Nettoyage et graissage chaîne', performedOn: addDays(now, -35), mileage: m1.currentMileage - 700, cost: 60, scheduleId: 'sch-004' }),
    rec(4, { motorcycleId: m1.id, serviceType: 'tires', title: 'Pneus Michelin Road 6 (paire)', performedOn: addDays(now, -310), mileage: m1.currentMileage - 7_900, cost: 2_100, notes: 'Montage et équilibrage inclus.', provider: 'Pneus Casablanca' }),
    rec(5, { motorcycleId: m1.id, serviceType: 'brake_pads', title: 'Plaquettes avant', performedOn: addDays(now, -420), mileage: m1.currentMileage - 11_000, cost: 480, scheduleId: 'sch-003' }),
    rec(6, { motorcycleId: m1.id, serviceType: 'air_filter', title: 'Filtre à air', performedOn: addDays(now, -400), mileage: m1.currentMileage - 10_600, cost: 220 }),
    rec(7, { motorcycleId: m2.id, serviceType: 'oil_change', title: 'Vidange scooter', performedOn: addDays(now, -95), mileage: m2.currentMileage - 1_400, cost: 150, scheduleId: 'sch-005' }),
    rec(8, { motorcycleId: m2.id, serviceType: 'battery', title: 'Batterie 12V', performedOn: addDays(now, -260), mileage: m2.currentMileage - 2_900, cost: 380 }),
    rec(9, { motorcycleId: m2.id, serviceType: 'general_service', title: 'Révision générale', performedOn: addDays(now, -200), mileage: m2.currentMileage - 2_400, cost: 300, notes: 'Courroie en bon état.', provider: 'Atelier Scooter Guéliz' }),
    rec(10, { motorcycleId: m1.id, serviceType: 'repair', title: 'Levier d’embrayage remplacé', performedOn: addDays(now, -60), mileage: m1.currentMileage - 1_500, cost: 650, notes: 'Levier tordu après une chute à l’arrêt.', provider: 'Garage Moto Maarif' }),
    rec(11, { motorcycleId: m1.id, serviceType: 'brake_fluid', title: 'Liquide de frein', performedOn: addDays(now, -250), mileage: m1.currentMileage - 6_200, cost: 180, nextDueOn: addDays(now, 480), scheduleId: 'sch-006' }),
  ];

  const sch = (n: number, o: Omit<MaintenanceSchedule, 'id' | 'isActive'>): MaintenanceSchedule => ({ id: id('sch', n), isActive: true, ...o });
  const maintenanceSchedules: MaintenanceSchedule[] = [
    // Overdue by mileage (4 300 km since a 4 000 km interval).
    sch(1, { motorcycleId: m1.id, serviceType: 'oil_change', title: 'Vidange moteur', intervalKm: 4_000, intervalDays: 180, lastDoneMileage: m1.currentMileage - 4_300, lastDoneOn: addDays(now, -170), nextDueMileage: m1.currentMileage - 300, nextDueOn: addDays(now, 10) }),
    sch(2, { motorcycleId: m1.id, serviceType: 'oil_filter', title: 'Filtre à huile', intervalKm: 8_000, intervalDays: null, lastDoneMileage: m1.currentMileage - 4_300, lastDoneOn: addDays(now, -170), nextDueMileage: m1.currentMileage + 3_700, nextDueOn: null }),
    // Upcoming soon by mileage.
    sch(3, { motorcycleId: m1.id, serviceType: 'brake_pads', title: 'Plaquettes de frein', intervalKm: 12_000, intervalDays: null, lastDoneMileage: m1.currentMileage - 11_000, lastDoneOn: addDays(now, -420), nextDueMileage: m1.currentMileage + 1_000, nextDueOn: null }),
    // Calendar-based, upcoming in 12 days.
    sch(4, { motorcycleId: m1.id, serviceType: 'chain', title: 'Graissage chaîne', intervalKm: 1_000, intervalDays: 47, lastDoneMileage: m1.currentMileage - 700, lastDoneOn: addDays(now, -35), nextDueMileage: m1.currentMileage + 300, nextDueOn: addDays(now, 12) }),
    // Calendar-only reminder, created from a record's "next maintenance date" (interval = the gap the user chose).
    sch(6, { motorcycleId: m1.id, serviceType: 'brake_fluid', title: 'Liquide de frein', intervalKm: null, intervalDays: 730, lastDoneMileage: m1.currentMileage - 6_200, lastDoneOn: addDays(now, -250), nextDueMileage: null, nextDueOn: addDays(now, 480) }),
    sch(5, { motorcycleId: m2.id, serviceType: 'oil_change', title: 'Vidange scooter', intervalKm: 3_000, intervalDays: 180, lastDoneMileage: m2.currentMileage - 1_400, lastDoneOn: addDays(now, -95), nextDueMileage: m2.currentMileage + 1_600, nextDueOn: addDays(now, 85) }),
  ];

  // ---- trips ----
  const t = (n: number, o: Partial<Trip> & Pick<Trip, 'motorcycleId' | 'title' | 'startedOn' | 'startOdometer' | 'endOdometer'>): Trip => ({
    id: id('trip', n), tripType: 'personal', startLocation: null, endLocation: null, destination: null, startedTime: null, endedOn: null, endedTime: null,
    trackedWithGps: false, gpsDistanceKm: null, route: null, notes: null, isFavorite: false, distanceKm: o.endOdometer - o.startOdometer, ...o,
  });
  const o1 = m1.currentMileage;
  // A demo-only recorded route (a gentle curve along the Casablanca coast); its distance is computed from the points, not typed in.
  const demoRoute: RoutePoint[] = Array.from({ length: 60 }, (_, i) => {
    const k = i / 59;
    return { lat: 33.56 + 0.04 * k + 0.004 * Math.sin(k * 9), lng: -7.78 + 0.18 * k, t: today.getTime() - 9 * 86_400_000 + i * 60_000, seg: 0 };
  });
  const demoGpsKm = Math.round(routeDistanceKm(demoRoute) * 100) / 100;
  const trips: Trip[] = [
    t(1, { motorcycleId: m1.id, title: 'Casablanca → Marrakech', tripType: 'touring', startLocation: 'Casablanca', endLocation: 'Marrakech', destination: 'Marrakech', startedOn: addDays(now, -22), startedTime: '08:30', endedOn: addDays(now, -22), endedTime: '13:10', startOdometer: o1 - 920, endOdometer: o1 - 470, isFavorite: true, notes: 'Autoroute A7, pause à Settat.' }),
    t(2, { motorcycleId: m1.id, title: 'Retour Marrakech → Casablanca', tripType: 'touring', startLocation: 'Marrakech', endLocation: 'Casablanca', destination: 'Casablanca', startedOn: addDays(now, -20), startedTime: '16:00', endedOn: addDays(now, -20), endedTime: '20:25', startOdometer: o1 - 470, endOdometer: o1 - 20 }),
    t(3, { motorcycleId: m1.id, title: 'Corniche Aïn Diab', tripType: 'other', startLocation: 'Casablanca', endLocation: 'Casablanca', destination: 'Casablanca', startedOn: addDays(now, -9), startedTime: '18:00', endedOn: addDays(now, -9), endedTime: '19:00', startOdometer: o1 - 20, endOdometer: o1, trackedWithGps: true, gpsDistanceKm: demoGpsKm, route: demoRoute }),
    t(4, { motorcycleId: m1.id, title: 'Casablanca → Essaouira', tripType: 'touring', startLocation: 'Casablanca', endLocation: 'Essaouira', destination: 'Essaouira', startedOn: addDays(now, -75), startedTime: '07:45', endedOn: addDays(now, -75), endedTime: '12:30', startOdometer: o1 - 1_900, endOdometer: o1 - 1_450, isFavorite: true, notes: 'Route côtière, vent fort après Safi.' }),
    t(5, { motorcycleId: m2.id, title: 'Trajet quotidien — Guéliz', tripType: 'commuting', startLocation: 'Domicile', endLocation: 'Bureau', destination: 'Marrakech', startedOn: addDays(now, -3), startedTime: '08:10', endedOn: addDays(now, -3), endedTime: '08:40', startOdometer: m2.currentMileage - 24, endOdometer: m2.currentMileage - 4 }),
  ];

  // ---- expenses (mirrors the DB triggers + manual entries) ----
  const expenses: Expense[] = [];
  for (const f of fuelRecords) {
    expenses.push({ id: `exp-${f.id}`, motorcycleId: f.motorcycleId, category: 'fuel', amount: f.totalPrice, spentOn: f.filledOn, description: f.station, sourceTable: 'fuel_records', sourceId: f.id });
  }
  for (const r of maintenanceRecords.filter((r) => r.cost > 0)) {
    expenses.push({ id: `exp-${r.id}`, motorcycleId: r.motorcycleId, category: 'maintenance', amount: r.cost, spentOn: r.performedOn, description: r.title, sourceTable: 'maintenance_records', sourceId: r.id });
  }
  const manual = (n: number, o: Pick<Expense, 'motorcycleId' | 'category' | 'amount' | 'spentOn' | 'description'>): Expense => ({ id: id('exp-man', n), sourceTable: null, sourceId: null, ...o });
  expenses.push(
    manual(1, { motorcycleId: m1.id, category: 'insurance', amount: 2_350, spentOn: addDays(now, -150), description: 'Assurance annuelle tous risques' }),
    manual(2, { motorcycleId: m2.id, category: 'insurance', amount: 780, spentOn: addDays(now, -120), description: 'Assurance annuelle responsabilité civile' }),
    manual(3, { motorcycleId: m1.id, category: 'registration', amount: 350, spentOn: addDays(now, -280), description: 'Vignette annuelle' }),
    manual(4, { motorcycleId: m1.id, category: 'equipment', amount: 1_450, spentOn: addDays(now, -60), description: 'Casque modulable' }),
    manual(5, { motorcycleId: m1.id, category: 'equipment', amount: 520, spentOn: addDays(now, -14), description: 'Gants été' }),
    manual(6, { motorcycleId: m1.id, category: 'repair', amount: 650, spentOn: addDays(now, -50), description: 'Remplacement levier d’embrayage' }),
    manual(8, { motorcycleId: m1.id, category: 'other', amount: 45, spentOn: addDays(now, -3), description: 'Lavage' }),
    manual(7, { motorcycleId: null, category: 'other', amount: 120, spentOn: addDays(now, -5), description: 'Parking mensuel' }),
  );

  // ---- documents ----
  const documentCategories: DocumentCategory[] = [
    { id: 'cat-registration', key: 'registration', labelFr: 'Carte grise', labelEn: 'Vehicle registration', labelAr: 'بطاقة التسجيل', hasExpiry: false, isSystem: true },
    { id: 'cat-insurance', key: 'insurance', labelFr: 'Assurance', labelEn: 'Insurance', labelAr: 'التأمين', hasExpiry: true, isSystem: true },
    { id: 'cat-inspection', key: 'technical_inspection', labelFr: 'Contrôle technique', labelEn: 'Technical inspection', labelAr: 'الفحص التقني', hasExpiry: true, isSystem: true },
    { id: 'cat-purchase', key: 'purchase', labelFr: 'Document d’achat', labelEn: 'Purchase document', labelAr: 'وثيقة الشراء', hasExpiry: false, isSystem: true },
    { id: 'cat-invoice', key: 'maintenance_invoice', labelFr: 'Facture d’entretien', labelEn: 'Maintenance invoice', labelAr: 'فاتورة صيانة', hasExpiry: false, isSystem: true },
    { id: 'cat-license', key: 'driving_license', labelFr: 'Permis de conduire', labelEn: 'Driving licence', labelAr: 'رخصة السياقة', hasExpiry: true, isSystem: true },
    { id: 'cat-other', key: 'other', labelFr: 'Autre', labelEn: 'Other', labelAr: 'أخرى', hasExpiry: false, isSystem: true },
  ];
  const d = (n: number, o: Omit<MotoDocument, 'id' | 'filePath' | 'mimeType' | 'sizeBytes' | 'reminderDaysBefore' | 'notes'> & Partial<MotoDocument>): MotoDocument => ({
    id: id('doc', n), filePath: `${DEMO_USER_ID}/demo-${n}.pdf`, mimeType: 'application/pdf', sizeBytes: 180_000 + n * 21_000, reminderDaysBefore: 30, notes: null, ...o,
  });
  const documents: MotoDocument[] = [
    d(1, { motorcycleId: m1.id, categoryId: 'cat-registration', title: 'Carte grise MT-07', issuedOn: addDays(now, -900), expiresOn: null }),
    d(2, { motorcycleId: m1.id, categoryId: 'cat-insurance', title: 'Attestation d’assurance MT-07', issuedOn: addDays(now, -150), expiresOn: addDays(now, 215) }),
    d(3, { motorcycleId: m1.id, categoryId: 'cat-inspection', title: 'Contrôle technique MT-07', issuedOn: addDays(now, -350), expiresOn: addDays(now, 18), reminderDaysBefore: 30, mimeType: 'image/jpeg' }),
    d(4, { motorcycleId: m2.id, categoryId: 'cat-insurance', title: 'Assurance PCX 125', issuedOn: addDays(now, -380), expiresOn: addDays(now, -15) }),
    d(6, { motorcycleId: m1.id, categoryId: 'cat-purchase', title: 'Facture d’achat MT-07', issuedOn: addDays(now, -900), expiresOn: null, notes: 'Concessionnaire Casablanca' }),
    d(5, { motorcycleId: null, categoryId: 'cat-license', title: 'Permis de conduire (cat. A)', issuedOn: addDays(now, -2_400), expiresOn: addDays(now, 1_700), mimeType: 'image/png' }),
  ];

  return { userId: DEMO_USER_ID, motorcycles, maintenanceRecords, maintenanceSchedules, fuelRecords, trips, expenses, documentCategories, documents };
}
