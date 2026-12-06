import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { calculateExpenseTotal, formatDate, fromPaisa } from '../lib/finance';

/**
 * Format currency safely for standard PDF typography
 * Using "PKR" or "Rs." to avoid glyph rendering issues in standard PDF fonts
 */
function formatPdfCurrency(amount, currencyCode = 'PKR') {
  const code = (currencyCode || 'PKR').toUpperCase();
  const numeric = Number(amount || 0);
  const formatted = numeric.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  });
  return `${code} ${formatted}`;
}

/**
 * Generates and downloads a comprehensive personal finance statement PDF
 */
export function exportFinancialReportPdf({
  transactions = [],
  budgets = [],
  totalBudgetPaisa = 0,
  categoryMap = {},
  paymentMap = {},
  preferences = {}
}) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: [360, 640]
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 24;
  const contentWidth = pageWidth - margin * 2;

  const totalExpense = calculateExpenseTotal(transactions);
  const hasOverallBudget = budgets.some((b) => b.categoryId === 'overall');
  const overallBudget = hasOverallBudget ? fromPaisa(totalBudgetPaisa) : null;
  const availableBalance = overallBudget === null ? null : overallBudget - totalExpense;

  const userName = preferences?.name?.trim() || 'User';
  const dateFormat = preferences?.dateFormat || 'DD MMM YYYY';
  const activeCurrency = (preferences?.currency || 'PKR').toUpperCase();
  const currentDate = new Date().toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

  // --- 1. Header Section ---
  doc.setFillColor(23, 99, 79); // PFA brand primary (#17634F)
  doc.rect(margin, margin, contentWidth, 5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(30, 41, 59); // Slate-800
  doc.text('Personal Financial Statement', margin, margin + 22, { maxWidth: contentWidth });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139); // Slate-500
  doc.text('PFA — Personal Finance App', margin, margin + 36);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  doc.text(`Account: ${userName}`, margin, margin + 51, { maxWidth: contentWidth });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Generated: ${currentDate}`, margin, margin + 64);

  // Divider
  doc.setDrawColor(226, 232, 240); // Slate-200
  doc.setLineWidth(1);
  doc.line(margin, margin + 74, pageWidth - margin, margin + 74);

  // --- 2. KPI / Summary Cards ---
  const cardY = margin + 84;
  const cardHeight = 38;
  const cardGap = 6;
  const drawSummaryCard = (index, label, value, color) => {
    const y = cardY + index * (cardHeight + cardGap);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(margin, y, contentWidth, cardHeight, 4, 4, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(label, margin + 10, y + 13);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...color);
    doc.text(value, margin + 10, y + 29, { maxWidth: contentWidth - 20 });
  };

  drawSummaryCard(0, 'TOTAL EXPENSES', formatPdfCurrency(totalExpense, activeCurrency), [220, 38, 38]);
  drawSummaryCard(
    1,
    'OVERALL BUDGET',
    overallBudget === null ? 'Not Set' : formatPdfCurrency(overallBudget, activeCurrency),
    [30, 41, 59]
  );
  drawSummaryCard(
    2,
    'AVAILABLE BALANCE',
    availableBalance === null ? '—' : formatPdfCurrency(availableBalance, activeCurrency),
    availableBalance === null ? [100, 116, 139] : availableBalance < 0 ? [220, 38, 38] : [5, 150, 105]
  );

  // --- 3. Category Breakdown Table ---
  const categorySummary = {};
  transactions.forEach((tx) => {
    const catId = tx.categoryId || 'unknown';
    const amount = Number(tx.amount || 0);
    if (!categorySummary[catId]) {
      categorySummary[catId] = { count: 0, amount: 0 };
    }
    categorySummary[catId].count += 1;
    categorySummary[catId].amount += amount;
  });

  const categoryRows = Object.entries(categorySummary)
    .map(([catId, data]) => {
      const name = categoryMap[catId]?.name || 'Other';
      const percent = totalExpense > 0 ? ((data.amount / totalExpense) * 100).toFixed(1) + '%' : '0%';
      return {
        amount: data.amount,
        row: [`${name}\n${data.count} transactions · ${percent}`, formatPdfCurrency(data.amount, activeCurrency)]
      };
    })
    .sort((a, b) => b.amount - a.amount)
    .map(({ row }) => row);

  let currentY = cardY + 3 * cardHeight + 2 * cardGap + 20;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(30, 41, 59);
  doc.text('Category Breakdown', margin, currentY);

  autoTable(doc, {
    startY: currentY + 6,
    margin: { left: margin, right: margin },
    head: [['Category / Share', 'Amount']],
    body: categoryRows.length ? categoryRows : [['No categories', formatPdfCurrency(0, activeCurrency)]],
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      cellPadding: 5,
      textColor: [51, 65, 85],
      lineColor: [226, 232, 240],
      lineWidth: 0.5
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [30, 41, 59],
      fontStyle: 'bold'
    },
    columnStyles: {
      0: { cellWidth: contentWidth - 100 },
      1: { halign: 'right', cellWidth: 100, fontStyle: 'bold' }
    }
  });

  // --- 4. Transaction Ledger Table ---
  const sortedTransactions = [...transactions].sort(
    (a, b) => (b.date || '').localeCompare(a.date || '')
  );

  const transactionRows = sortedTransactions.map((tx) => [
    formatDate(tx.date, dateFormat),
    `${tx.title || 'Expense'}\n${categoryMap[tx.categoryId]?.name || 'Other'} · ${paymentMap[tx.paymentMethodId]?.name || 'Cash'}`,
    formatPdfCurrency(tx.amount, activeCurrency)
  ]);

  const afterCategoryY = doc.lastAutoTable.finalY + 22;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(30, 41, 59);
  doc.text('Transaction Ledger', margin, afterCategoryY);

  autoTable(doc, {
    startY: afterCategoryY + 6,
    margin: { left: margin, right: margin, bottom: 40 },
    head: [['Date', 'Transaction / Method', 'Amount']],
    body: transactionRows.length
      ? transactionRows
      : [['—', 'No transactions recorded', formatPdfCurrency(0, activeCurrency)]],
    theme: 'striped',
    styles: {
      fontSize: 8,
      cellPadding: 5,
      textColor: [51, 65, 85]
    },
    headStyles: {
      fillColor: [23, 99, 79],
      textColor: [255, 255, 255],
      fontStyle: 'bold'
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    columnStyles: {
      0: { cellWidth: 48 },
      1: { cellWidth: contentWidth - 48 - 90 },
      2: { halign: 'right', cellWidth: 90, fontStyle: 'bold' }
    },
    didDrawPage: (data) => {
      // --- 5. Footer on every page ---
      const pageNumber = doc.internal.getCurrentPageInfo().pageNumber;
      const totalPages = doc.internal.getNumberOfPages();

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184); // Slate-400
      doc.text(
        'PFA · Confidential',
        margin,
        pageHeight - 16
      );
      doc.text(
        `Page ${pageNumber} of ${totalPages}`,
        pageWidth - margin,
        pageHeight - 16,
        { align: 'right' }
      );
    }
  });

  // Save the generated document
  const fileDate = new Date().toISOString().slice(0, 10);
  doc.save(`pws-statement-${fileDate}.pdf`);
  return true;
}
