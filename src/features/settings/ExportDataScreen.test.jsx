import { afterEach, describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ExportDataScreen } from './ExportDataScreen';
import { setLanguage } from '../../i18n';

describe('ExportDataScreen', () => {
  afterEach(() => setLanguage('en'));

  const defaultProps = {
    status: { type: 'idle', message: '' },
    onExportPdf: vi.fn(),
    onExportJson: vi.fn(),
    onClearData: vi.fn(),
    onBack: vi.fn()
  };

  it('keeps PDF and JSON export actions while removing the spreadsheet box and PDF notice', () => {
    render(<ExportDataScreen {...defaultProps} />);

    fireEvent.click(screen.getByRole('button', { name: /Export PDF Statement/i }));
    fireEvent.click(screen.getByRole('button', { name: /Export JSON Backup/i }));

    expect(defaultProps.onExportPdf).toHaveBeenCalledOnce();
    expect(defaultProps.onExportJson).toHaveBeenCalledOnce();
    expect(screen.queryByText('Backup & Spreadsheet')).toBeNull();
    expect(screen.queryByRole('button', { name: /Export CSV Ledger/i })).toBeNull();
    expect(screen.queryByText(/financial details remain completely private and offline/i)).toBeNull();
    expect(screen.getByText(/Local finance rows are not individually account-tagged/i)).toBeTruthy();
  });

  it('requires explicit confirmation before clearing local and current-account cloud data', () => {
    const onClearData = vi.fn();
    render(
      <ExportDataScreen
        {...defaultProps}
        accountUserId="account-a"
        accountEmail="person@example.test"
        onClearData={onClearData}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Clear Local & Cloud Data' }));
    expect(screen.getByRole('dialog', { name: /Clear local and cloud finance data/i })).toBeTruthy();
    expect(screen.getByText(/person@example\.test/)).toBeTruthy();
    expect(screen.getByText(/Other devices are not wiped/i)).toBeTruthy();
    expect(onClearData).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClearData).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Clear Local & Cloud Data' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear Data' }));
    expect(onClearData).toHaveBeenCalledWith('account-a');
  });

  it('allows a confirmed local-only clear when signed out and surfaces clear failures', () => {
    const onClearData = vi.fn();
    const { rerender } = render(
      <ExportDataScreen
        {...defaultProps}
        onClearData={onClearData}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Clear Local Data' }));
    expect(screen.getByRole('dialog', { name: /Clear local finance data/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear Data' }));
    expect(onClearData).toHaveBeenCalledWith(null);

    rerender(
      <ExportDataScreen
        {...defaultProps}
        status={{ type: 'error', message: 'Cloud clear was not confirmed.' }}
        onClearData={onClearData}
      />
    );
    expect(screen.getByRole('alert').textContent).toContain('Cloud clear was not confirmed.');
  });

  it('updates export actions and clear confirmation when the interface language changes', () => {
    setLanguage('de');
    render(
      <ExportDataScreen
        {...defaultProps}
        accountUserId="account-a"
        accountEmail="person@example.test"
      />
    );

    expect(screen.getByRole('button', { name: 'JSON-Sicherung exportieren' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'PDF-Auszug' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lokale und Cloud-Daten löschen' }));
    expect(screen.getByRole('dialog', { name: 'Lokale und Cloud-Finanzdaten löschen?' })).toBeTruthy();
    expect(screen.getByText(/person@example\.test/)).toBeTruthy();
  });
});
