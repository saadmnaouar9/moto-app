import { useRouter } from 'expo-router';
import { FileDown, Plus, SearchX, Wallet } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackButton } from '@/components/layout/BackButton';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { filterExpenses, isFilteringExpenses, NO_EXPENSE_FILTERS, type ExpenseFilters, type ExpenseSource } from '@/domain/expenses';
import { EXPENSE_CATEGORIES, type ExpenseCategory } from '@/domain/types';
import { CATEGORY_ICON } from '@/features/expenses/meta';
import { ExpenseRow } from '@/features/expenses/rows';
import { useCsvExport } from '@/features/expenses/useCsvExport';
import { useExpensesData } from '@/features/expenses/useExpensesData';
import { useFormat } from '@/lib/format';
import { maskDateInput, parseDateInput, parseDecimal } from '@/lib/input';
import { spacing } from '@/theme/tokens';

const amountOrNull = (raw: string): number | null => {
  const n = parseDecimal(raw);
  return n === null || Number.isNaN(n) ? null : n;
};

/** Search + filters (category, source, motorcycle, date range, amount range) over every expense, with live totals. */
export default function ExpenseHistory() {
  const { t } = useTranslation();
  const f = useFormat();
  const router = useRouter();
  const { view, motorcycles, nameOf, isLoading, isError, refetch } = useExpensesData();
  const exporter = useCsvExport(nameOf);
  const [filters, setFilters] = useState<ExpenseFilters>(NO_EXPENSE_FILTERS);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const back = <View style={{ marginStart: -8, marginBottom: 4 }}><BackButton fallback="/expenses" /></View>;

  const applied = useMemo<ExpenseFilters>(() => ({ ...filters, from: parseDateInput(from) ?? null, to: parseDateInput(to) ?? null, minAmount: amountOrNull(min), maxAmount: amountOrNull(max) }), [filters, from, to, min, max]);
  const results = useMemo(() => (view ? filterExpenses(view.all, applied, (c) => t(`categories.${c}`)) : []), [view, applied, t]);
  const total = useMemo(() => Math.round(results.reduce((s, e) => s + e.amount, 0) * 100) / 100, [results]);

  const title = t('expenses.history.title');
  if (isLoading) return <Screen title={title} headerLeft={back}><Skeleton height={50} rounded={14} /><View style={{ height: 16 }} /><Skeleton height={220} rounded={14} /></Screen>;
  if (isError) return <Screen title={title} headerLeft={back}><Card><ErrorState title={t('expenses.loadErrorTitle')} body={t('states.errorBody')} retryLabel={t('common.retry')} onRetry={refetch} /></Card></Screen>;
  if (!view) return <Screen title={title} headerLeft={back}><Skeleton height={220} rounded={14} /></Screen>;

  const filtering = isFilteringExpenses(applied) || from !== '' || to !== '' || min !== '' || max !== '';
  const set = (p: Partial<ExpenseFilters>) => setFilters((cur) => ({ ...cur, ...p }));
  const reset = () => { setFilters(NO_EXPENSE_FILTERS); setFrom(''); setTo(''); setMin(''); setMax(''); };
  const toggleCategory = (c: ExpenseCategory) => set({ categories: filters.categories.includes(c) ? filters.categories.filter((x) => x !== c) : [...filters.categories, c] });
  const add = () => router.push('/expense/new');
  const dateBad = (raw: string) => raw !== '' && parseDateInput(raw) === undefined;

  return (
    <Screen title={title} headerLeft={back} headerRight={<IconButton icon={Plus} label={t('expenses.add')} tone="accent" onPress={add} />}>
      {view.all.length === 0 ? (
        <Card><EmptyState icon={Wallet} title={t('expenses.emptyTitle')} body={t('expenses.emptyBody')} action={{ label: t('expenses.add'), icon: Plus, onPress: add }} /></Card>
      ) : (
        <View style={{ gap: spacing.lg }}>
          <Input label={t('expenses.history.search')} value={filters.query} onChangeText={(query) => set({ query })} returnKeyType="search" autoCapitalize="none" autoCorrect={false} />
          <View style={{ gap: spacing.sm }}>
            <Text variant="caption" tone="secondary" style={{ fontFamily: 'Inter_500Medium' }}>{t('expenses.history.categories')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {EXPENSE_CATEGORIES.map((c) => <Chip key={c} icon={CATEGORY_ICON[c]} label={t(`categories.${c}`)} selected={filters.categories.includes(c)} onPress={() => toggleCategory(c)} />)}
            </View>
          </View>
          <View style={{ gap: spacing.sm }}>
            <Text variant="caption" tone="secondary" style={{ fontFamily: 'Inter_500Medium' }}>{t('expenses.history.type')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {(['all', 'automatic', 'manual'] as ExpenseSource[]).map((s) => <Chip key={s} label={t(s === 'all' ? 'expenses.history.all' : `expenses.${s}`)} selected={filters.source === s} onPress={() => set({ source: s })} />)}
            </View>
          </View>
          {motorcycles.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              <Text variant="caption" tone="secondary" style={{ fontFamily: 'Inter_500Medium' }}>{t('expenses.history.motorcycle')}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                <Chip label={t('expenses.history.all')} selected={filters.motorcycleId === null} onPress={() => set({ motorcycleId: null })} />
                {motorcycles.map((m) => <Chip key={m.id} label={`${m.brand} ${m.model}`} selected={filters.motorcycleId === m.id} onPress={() => set({ motorcycleId: m.id })} />)}
                <Chip label={t('expenses.noMotorcycle')} selected={filters.motorcycleId === 'none'} onPress={() => set({ motorcycleId: 'none' })} />
              </View>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 1 }}><Input label={t('expenses.history.from')} value={from} onChangeText={(v) => setFrom(maskDateInput(v))} keyboardType="number-pad" maxLength={10} placeholder={t('expenses.form.hints.date')} error={dateBad(from) ? t('expenses.form.validation.date') : undefined} /></View>
            <View style={{ flex: 1 }}><Input label={t('expenses.history.to')} value={to} onChangeText={(v) => setTo(maskDateInput(v))} keyboardType="number-pad" maxLength={10} placeholder={t('expenses.form.hints.date')} error={dateBad(to) ? t('expenses.form.validation.date') : undefined} /></View>
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 1 }}><Input label={t('expenses.history.min')} value={min} onChangeText={setMin} keyboardType="decimal-pad" suffix="DH" /></View>
            <View style={{ flex: 1 }}><Input label={t('expenses.history.max')} value={max} onChangeText={setMax} keyboardType="decimal-pad" suffix="DH" /></View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
            <Text variant="caption" tone="tertiary" accessibilityRole="text" accessibilityLiveRegion="polite" testID="expenses-results">{t('expenses.history.results', { count: results.length })}</Text>
            <Text variant="bodyStrong" testID="expenses-results-total">{t('expenses.history.total', { value: f.money(total) })}</Text>
          </View>
          {results.length > 0 ? (
            <>
              <Card padded={false}>{results.map((e, i) => <ExpenseRow key={e.id} expense={e} motorcycle={nameOf(e.motorcycleId)} last={i === results.length - 1} onPress={() => router.push({ pathname: '/expense/[id]', params: { id: e.id } })} />)}</Card>
              <Button label={t('expenses.exportResults')} icon={FileDown} variant="secondary" fullWidth onPress={() => void exporter(results).then((ok) => ok && toast.success(t('expenses.exported')))} />
            </>
          ) : (
            <Card>
              <EmptyState icon={SearchX} title={t('expenses.history.noResultsTitle')} body={t('expenses.history.noResultsBody')} />
              {filtering ? <View style={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.lg }}><Button label={t('expenses.history.clear')} variant="secondary" fullWidth onPress={reset} /></View> : null}
            </Card>
          )}
          {filtering && results.length > 0 ? <Button label={t('expenses.history.clear')} variant="ghost" fullWidth onPress={reset} /> : null}
        </View>
      )}
    </Screen>
  );
}
