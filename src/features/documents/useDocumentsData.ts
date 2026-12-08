import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { toISODate } from '@/domain/dates';
import { categoryLabel, sortDocuments, summarizeDocuments } from '@/domain/documents';
import type { DocumentCategory } from '@/domain/types';
import { useSelectedMotorcycle } from '@/features/garage/queries';
import { useDocumentCategories, useDocuments } from './queries';

type Lang = 'fr' | 'en' | 'ar';

/** Everything the vault screens need: documents (urgent first), categories with localized labels, and the expiry summary. */
export function useDocumentsData() {
  const { i18n } = useTranslation();
  const lang = (['fr', 'en', 'ar'].includes(i18n.language) ? i18n.language : 'fr') as Lang;
  const sel = useSelectedMotorcycle();
  const docs = useDocuments();
  const cats = useDocumentCategories();
  const today = toISODate(new Date());

  const view = useMemo(() => {
    if (!docs.data || !cats.data) return null;
    const byId = new Map<string, DocumentCategory>(cats.data.map((c) => [c.id, c]));
    return {
      documents: sortDocuments(docs.data, today),
      categories: cats.data,
      categoryOf: (id: string) => byId.get(id),
      labelOf: (id: string) => categoryLabel(byId.get(id), lang),
      summary: summarizeDocuments(docs.data, today),
    };
  }, [docs.data, cats.data, today, lang]);

  const nameOf = useMemo(() => {
    const map = new Map(sel.motorcycles.map((m) => [m.id, `${m.brand} ${m.model}`]));
    return (id: string | null) => (id ? (map.get(id) ?? null) : null);
  }, [sel.motorcycles]);

  return {
    view, today, lang, moto: sel.selected, motorcycles: sel.motorcycles, nameOf,
    isLoading: sel.isPending || docs.isPending || cats.isPending,
    isError: sel.isError || docs.isError || cats.isError,
    isRefetching: docs.isRefetching || sel.isRefetching,
    refetch: () => void Promise.all([sel.refetch(), docs.refetch(), cats.refetch()]),
  };
}
