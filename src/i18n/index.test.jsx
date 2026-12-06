import { afterEach, describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { WeeklyTrendChart } from '../features/dashboard/WeeklyTrendChart';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { catalogs, getDirection, getLanguage, getLocale, setLanguage, translate, translateSystemName, useI18n } from './index';

const statusMessageKeys = [
  'Failed to load saved data.',
  'Could not save setup. Please try again.',
  'Preferences saved.',
  'Could not save preferences. Please try again.',
  'Could not save currency preference.',
  'Could not save language preference.',
  'Could not save date format.',
  'Enter a valid date and positive budget amount.',
  'Enter a valid number of days between 1 and 365.',
  'Budget saved.',
  'Could not save budget. Please try again.',
  'Could not save transaction. Please try again.',
  'Amount must be at least PKR 0.01 and within the supported range.',
  'Select a valid transaction date.',
  'Enter a category name.',
  'A category with this name already exists.',
  'Category added.',
  'Could not add the category. Please try again.',
  'Enter a payment method name.',
  'A payment method with this name already exists.',
  'Payment method added.',
  'Could not add the payment method. Please try again.',
  'Enter a payment method name before saving.',
  'This payment method no longer exists. Reopen Payment Methods to refresh the list.',
  'Payment method updated.',
  'Could not update the payment method. Please try again.',
  'Default payment method updated.',
  'Could not save default payment method.',
  'At least one payment method must remain.',
  'Payment method deleted. Transactions using it were moved to {name}.',
  'Could not remove the payment method. Please try again.',
  'Enter a category name before saving.',
  'This category no longer exists. Reopen Categories to refresh the list.',
  'Category updated.',
  'Could not update the category. Please try again.',
  'Default category updated.',
  'Could not save default category.',
  'At least one category must remain.',
  'Category deleted. Transactions using it were moved to {name}.',
  'Could not remove the category. Please try again.',
  'Enter a budget type name.',
  'A budget type with this name already exists.',
  'Budget type added.',
  'Could not add budget type. Please try again.',
  'Enter a budget type name before saving.',
  'Budget type updated.',
  'Could not update budget type. Please try again.',
  'Default budget type updated.',
  'Could not save default budget type.',
  'At least one budget type must remain.',
  'Budget type deleted. Associated budgets were moved to {name}.',
  'Could not remove budget type. Please try again.',
  'JSON backup exported successfully.',
  'Could not export your backup. Please try again.',
  'CSV ledger exported successfully.',
  'Could not export your CSV ledger. Please try again.',
  'PDF statement exported successfully.',
  'Could not export your PDF statement. Please try again.',
  'The selected file is not a valid PFA backup.',
  'Backup was restored, but the app could not reload the data. Restart the app to refresh it.',
  'This older backup has no Notes data; existing local Notes were left unchanged.',
  '{count} income transaction(s) were not imported.',
  'Backup restored successfully.',
  'Backup restored. This older backup has no Notes data; existing local Notes were left unchanged.',
  'Backup restored. {count} income transaction(s) were not imported.',
  'Backup restored. This older backup has no Notes data; existing local Notes were left unchanged. {count} income transaction(s) were not imported.',
  'Could not restore the selected backup. Your current data was not changed.',
  'Wait for the current sync operation to finish before clearing data.',
  'The signed-in account changed. No finance data was cleared.',
  'A cloud account is now signed in. Reopen this action to confirm clearing that account too.',
  'Wait for the cloud account session to finish loading.',
  'Cloud sync is not ready. No finance data was cleared.',
  'Local and cloud finance data were cleared, but the sync status could not be refreshed. Sync remains paused.',
  'Local finance data and Notes cleared, along with this account’s cloud finance rows. Your Auth account and security settings remain; sync is paused until a new sync preview.',
  'Local finance data and Notes cleared. Cloud account data and security settings were not changed.',
  'Cloud finance data was cleared, but the local device reset did not fully complete.',
  'Cloud clear was not confirmed. Local finance rows were not cleared and sync remains paused.',
  'No local or cloud data was cleared.',
  'Please try again.',
  'Local device data clear did not fully complete.',
  'Cloud finance data was cleared, but the local device reset did not fully complete. {reason}',
  'Cloud clear was not confirmed. Local finance rows were not cleared and sync remains paused. {reason}',
  'No local or cloud data was cleared. {reason}',
  'Local device data clear did not fully complete. {reason}'
];

function findSourceFiles(directory, excludedFiles, files = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (file.replace(/\\/g, '/').includes('/src/i18n')) continue;
      findSourceFiles(file, excludedFiles, files);
    } else if (/\.(jsx?|tsx?)$/.test(entry.name)
      && !entry.name.includes('.test.')
      && !excludedFiles.has(entry.name)) {
      files.push(file);
    }
  }
  return files;
}

function findLiteralMessages() {
  const excludedFiles = new Set();
  const sourceFiles = findSourceFiles(path.join(process.cwd(), 'src'), excludedFiles);
  const messages = new Set();
  const literalCall = /\b(?:t|translate)\(\s*(['"])(.*?)\1/g;
  for (const file of sourceFiles) {
    const source = readFileSync(file, 'utf8');
    let match;
    while ((match = literalCall.exec(source))) messages.add(match[2]);
  }
  return messages;
}

function LocalizationProbe() {
  const { t, language, locale, direction } = useI18n();
  return (
    <output data-language={language} data-locale={locale} data-direction={direction}>
      {t('Save')}
    </output>
  );
}

describe('runtime localization', () => {
  afterEach(() => act(() => setLanguage('en')));

  it('switches translated UI copy, locale, and document direction at runtime', () => {
    render(<LocalizationProbe />);
    expect(screen.getByText('Save')).toBeTruthy();

    act(() => setLanguage('de'));
    expect(screen.getByText('Speichern')).toBeTruthy();
    expect(getLanguage()).toBe('de');
    expect(getLocale()).toBe('de-DE');
    expect(getDirection()).toBe('ltr');
    expect(document.documentElement.lang).toBe('de');
    expect(document.documentElement.dir).toBe('ltr');

    act(() => setLanguage('ur'));
    expect(screen.getByText('محفوظ کریں')).toBeTruthy();
    expect(getLocale()).toBe('ur-PK');
    expect(getDirection()).toBe('rtl');
    expect(document.documentElement.lang).toBe('ur');
    expect(document.documentElement.dir).toBe('rtl');
  });

  it('keeps catalog keys aligned and every catalog value defined', () => {
    const englishKeys = Object.keys(catalogs.en).sort();
    expect(Object.keys(catalogs.de).sort()).toEqual(englishKeys);
    expect(Object.keys(catalogs.ur).sort()).toEqual(englishKeys);
    for (const language of ['en', 'de', 'ur']) {
      for (const key of englishKeys) {
        expect(typeof catalogs[language][key]).toBe('string');
      }
    }
    expect(catalogs.de.Save).toBe('Speichern');
    expect(catalogs.ur.Save).toBe('محفوظ کریں');
  });

  it('covers literal translation calls in the in-scope UI source', () => {
    const missing = [...findLiteralMessages()].filter((message) => (
      !Object.prototype.hasOwnProperty.call(catalogs.en, message)
    ));
    expect(missing).toEqual([]);
  });

  it('updates chart labels when the selected language changes', async () => {
    render(
      <WeeklyTrendChart
        weeklySpending={[{
          isoDate: '2026-01-01',
          expenses: 125,
          remainingBalance: 800
        }]}
      />
    );

    await act(async () => setLanguage('de'));
    expect(screen.getByText('Ausgewählter Tag')).toBeTruthy();
    expect(screen.getAllByText('Ausgabe')).toHaveLength(2);
    expect(screen.getAllByText('Verfügbar')).toHaveLength(2);
    expect(screen.getByRole('img', {
      name: 'Tägliche Ausgaben auf der linken und verfügbares Guthaben auf der rechten Achse'
    })).toBeTruthy();
  });

  it('has German and Urdu translations for fixed hook and account-clear status messages', () => {
    for (const key of statusMessageKeys) {
      expect(catalogs.en[key], `missing English status key: ${key}`).toBe(key);
      expect(catalogs.de[key], `missing German status translation: ${key}`).not.toBe(key);
      expect(catalogs.ur[key], `missing Urdu status translation: ${key}`).not.toBe(key);
    }

    setLanguage('de');
    expect(translate('Category deleted. Transactions using it were moved to General.'))
      .toBe('Kategorie gelöscht. Transaktionen damit wurden zu General verschoben.');
    expect(translate('Payment method deleted. Transactions using it were moved to Cash.'))
      .toBe('Zahlungsmethode gelöscht. Transaktionen damit wurden zu Cash verschoben.');
    expect(translate('Budget type deleted. Associated budgets were moved to Other.'))
      .toBe('Budgettyp gelöscht. Zugehörige Budgets wurden zu Other verschoben.');
    expect(translate('Cloud finance data was cleared, but the local device reset did not fully complete. Device is busy.'))
      .toBe('Cloud-Finanzdaten wurden gelöscht, aber das Zurücksetzen des Geräts wurde nicht vollständig abgeschlossen. Device is busy.');
    expect(translate('Cloud finance data was cleared, but the local device reset did not fully complete. Please try again.'))
      .toBe('Cloud-Finanzdaten wurden gelöscht, aber das Zurücksetzen des Geräts wurde nicht vollständig abgeschlossen. Bitte versuchen Sie es erneut.');
    expect(translate('Supabase rejected the request with error 429.'))
      .toBe('Supabase rejected the request with error 429.');
  });

  it('translates only unchanged built-in names and interpolates user-entered values', () => {
    setLanguage('de');
    expect(translateSystemName('cat-food', 'Food')).toBe('Essen');
    expect(translateSystemName('cat-food', 'My groceries')).toBe('My groceries');
    expect(translateSystemName('custom-category', 'Food')).toBe('Food');
    expect(translate('View {name} transaction', { name: 'Rent notes' })).toBe('Transaktion Rent notes anzeigen');
  });
});
