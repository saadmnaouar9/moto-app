import { File, FileBadge, FileCheck, FileText, Receipt, ShieldCheck, ShoppingCart, UserRound, type LucideIcon } from 'lucide-react-native';
import { DOCUMENT_MAX_BYTES, type DocumentStatus } from '@/domain/documents';

const ICONS: Record<string, LucideIcon> = {
  registration: FileText, insurance: ShieldCheck, technical_inspection: FileCheck, purchase: ShoppingCart, maintenance_invoice: Receipt, driving_license: UserRound,
};
export const categoryIcon = (key: string | undefined): LucideIcon => (key ? ICONS[key] : undefined) ?? (key === 'other' ? File : FileBadge);

export const STATUS_TONE: Record<DocumentStatus, 'success' | 'warning' | 'danger' | 'neutral'> = { valid: 'success', expiringSoon: 'warning', expired: 'danger', noExpiry: 'neutral' };

export const formatBytes = (n: number, lang: 'fr' | 'en' | 'ar'): string => {
  const u = lang === 'fr' ? ['o', 'Ko', 'Mo'] : lang === 'ar' ? ['ب', 'ك.ب', 'م.ب'] : ['B', 'KB', 'MB'];
  if (n < 1024) return `${n} ${u[0]}`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} ${u[1]}`;
  return `${(n / 1024 / 1024).toFixed(1).replace('.', lang === 'en' ? '.' : ',')} ${u[2]}`;
};
export const MAX_MB = DOCUMENT_MAX_BYTES / 1024 / 1024;
