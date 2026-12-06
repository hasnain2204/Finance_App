import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ExportDataScreen } from './ExportDataScreen';

describe('ExportDataScreen', () => {
  it('exposes PDF statement, JSON backup, and CSV ledger export actions', () => {
    const onExportPdf = vi.fn();
    const onExportJson = vi.fn();
    const onExportCsv = vi.fn();
    render(
      <ExportDataScreen
        status={{ type: 'idle', message: '' }}
        onExportPdf={onExportPdf}
        onExportJson={onExportJson}
        onExportCsv={onExportCsv}
        onBack={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Export PDF Statement/i }));
    fireEvent.click(screen.getByRole('button', { name: /Export JSON Backup/i }));
    fireEvent.click(screen.getByRole('button', { name: /Export CSV Ledger/i }));

    expect(onExportPdf).toHaveBeenCalledTimes(1);
    expect(onExportJson).toHaveBeenCalledTimes(1);
    expect(onExportCsv).toHaveBeenCalledTimes(1);
  });
});
