import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Badge, Button, ConfirmDialog, EmptyState, ProgressBar } from '@/components/ui';
import { useSettings } from '@/store/settings';
import { ThemeProvider } from '@/theme/ThemeProvider';

const wrap = (ui: React.ReactElement) => render(<ThemeProvider>{ui}</ThemeProvider>);

describe('UI primitives', () => {
  it('Button calls onPress and is blocked while loading', async () => {
    const onPress = jest.fn();
    const { rerender } = await wrap(<Button label="Save" onPress={onPress} />);
    await fireEvent.press(screen.getByLabelText('Save'));
    expect(onPress).toHaveBeenCalledTimes(1);
    await rerender(<ThemeProvider><Button label="Save" loading onPress={onPress} /></ThemeProvider>);
    await fireEvent.press(screen.getByLabelText('Save'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('ConfirmDialog confirm and cancel fire their callbacks', async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    await wrap(<ConfirmDialog visible destructive title="Delete?" message="Sure" confirmLabel="Delete" cancelLabel="Cancel" onConfirm={onConfirm} onCancel={onCancel} />);
    await fireEvent.press(screen.getByLabelText('Delete'));
    await fireEvent.press(screen.getByLabelText('Cancel'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('EmptyState renders its action', async () => {
    const onPress = jest.fn();
    await wrap(<EmptyState title="Empty" body="Nothing yet" action={{ label: 'Add', onPress }} />);
    await fireEvent.press(screen.getByLabelText('Add'));
    expect(onPress).toHaveBeenCalled();
  });

  it('ProgressBar clamps invalid values', async () => {
    await wrap(<ProgressBar value={5} />);
    expect(screen.getByRole('progressbar').props.accessibilityValue.now).toBe(100);
    await wrap(<ProgressBar value={Number.NaN} />);
  });

  it('Badge renders its label', async () => {
    await wrap(<Badge label="Overdue" tone="danger" />);
    expect(screen.getByText('Overdue')).toBeTruthy();
  });
});

describe('settings store', () => {
  it('updates theme preference and language', () => {
    useSettings.getState().setThemePreference('light');
    useSettings.getState().setLanguage('ar');
    expect(useSettings.getState().themePreference).toBe('light');
    expect(useSettings.getState().language).toBe('ar');
  });
});
