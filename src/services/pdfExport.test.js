import { describe, it, expect, vi, beforeEach } from 'vitest';
import { exportFinancialReportPdf } from './pdfExport';

const { textMock, saveMock, constructorMock, autoTableMock } = vi.hoisted(() => ({
  textMock: vi.fn(),
  saveMock: vi.fn(),
  constructorMock: vi.fn(),
  autoTableMock: vi.fn()
}));

// Mock jsPDF save and constructor
vi.mock('jspdf', () => {
  const mockDoc = {
    internal: {
      pageSize: {
        getWidth: () => 360,
        getHeight: () => 640
      },
      getNumberOfPages: () => 1,
      getCurrentPageInfo: () => ({ pageNumber: 1 })
    },
    lastAutoTable: {
      finalY: 150
    },
    setFillColor: vi.fn(),
    setDrawColor: vi.fn(),
    setLineWidth: vi.fn(),
    setTextColor: vi.fn(),
    setFont: vi.fn(),
    setFontSize: vi.fn(),
    rect: vi.fn(),
    roundedRect: vi.fn(),
    line: vi.fn(),
    text: textMock,
    save: saveMock
  };

  return {
    jsPDF: function MockJsPdf(options) {
      constructorMock(options);
      return mockDoc;
    }
  };
});

vi.mock('jspdf-autotable', () => {
  return {
    default: vi.fn((doc, options) => {
      autoTableMock(doc, options);
      if (options?.didDrawPage) {
        options.didDrawPage({});
      }
    })
  };
});

describe('exportFinancialReportPdf', () => {
  beforeEach(() => {
    textMock.mockClear();
    saveMock.mockClear();
    constructorMock.mockClear();
    autoTableMock.mockClear();
  });

  it('generates and saves a financial report PDF without errors', () => {
    const transactions = [
      { id: 1, title: 'Groceries', amount: 3500, categoryId: 'cat-1', paymentMethodId: 'pm-1', date: '2026-11-10' }
    ];
    const budgets = [{ id: 'budget-all-overall', categoryId: 'overall', amount: 5000000 }];
    const categoryMap = { 'cat-1': { id: 'cat-1', name: 'Food' } };
    const paymentMap = { 'pm-1': { id: 'pm-1', name: 'Cash' } };
    const preferences = { name: 'Muhammad Hasnain', dateFormat: 'DD MMM YYYY' };

    const result = exportFinancialReportPdf({
      transactions,
      budgets,
      totalBudgetPaisa: 5000000,
      categoryMap,
      paymentMap,
      preferences
    });

    expect(result).toBe(true);
    expect(constructorMock).toHaveBeenCalledWith({
      orientation: 'portrait',
      unit: 'pt',
      format: [360, 640]
    });
    expect(autoTableMock.mock.calls[0][1].head[0]).toHaveLength(2);
    expect(autoTableMock.mock.calls[1][1].head[0]).toHaveLength(3);
  });

  it('formats PDF currency using the active user currency instead of hardcoding PKR', () => {
    exportFinancialReportPdf({
      transactions: [{ id: 1, type: 'expense', title: 'Laptop', amount: 1200, categoryId: 'cat-1', paymentMethodId: 'pm-1', date: '2026-11-10' }],
      budgets: [{ id: 'budget-all-overall', categoryId: 'overall', amount: 500000 }],
      totalBudgetPaisa: 500000,
      categoryMap: { 'cat-1': { id: 'cat-1', name: 'Tech' } },
      paymentMap: { 'pm-1': { id: 'pm-1', name: 'Card' } },
      preferences: { name: 'Hasnain', currency: 'USD', dateFormat: 'DD MMM YYYY' }
    });

    const renderedStrings = textMock.mock.calls.map(([value]) => String(value));
    expect(renderedStrings.some((value) => value.includes('USD 1,200'))).toBe(true);
    expect(renderedStrings.some((value) => value.includes('PKR '))).toBe(false);
  });
});
