import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AnalyticsScreen } from './AnalyticsScreen';
import { getLocalDateString, setGlobalCurrency, toPaisa } from '../../lib/finance';

describe('AnalyticsScreen', () => {
  afterEach(() => {
    setGlobalCurrency('PKR');
  });

  it('uses active monthly budget for this-month adherence and renders active currency in footnote', () => {
    setGlobalCurrency('USD');
    const currentMonth = getLocalDateString().slice(0, 7);
    render(
      <AnalyticsScreen
        transactions={[
          { id: 1, type: 'expense', title: 'Coffee', amount: 500, categoryId: 'cat-food', paymentMethodId: 'pm-cash', date: `${currentMonth}-05` }
        ]}
        totalBudgetPaisa={toPaisa(10000)}
        monthlyBudget={2000}
        monthlyExpense={500}
        monthlyExpenseTrend={[]}
        monthlyBudgetTrend={[]}
        categoryMap={{ 'cat-food': { id: 'cat-food', name: 'Food' } }}
        paymentMap={{ 'pm-cash': { id: 'pm-cash', name: 'Cash' } }}
        currency="USD"
        onOpenTransaction={vi.fn()}
      />
    );

    expect(screen.getByText(/25% of your monthly budget has been used/i)).toBeTruthy();
    expect(screen.getByText(/Expense totals by month · USD/i)).toBeTruthy();
  });

  it('uses accessible button elements for drilldown transactions', () => {
    const currentMonth = getLocalDateString().slice(0, 7);
    const onOpenTransaction = vi.fn();
    render(
      <AnalyticsScreen
        transactions={[
          { id: 1, type: 'expense', title: 'Groceries', amount: 500, categoryId: 'cat-food', paymentMethodId: 'pm-cash', date: `${currentMonth}-05` }
        ]}
        totalBudgetPaisa={toPaisa(2000)}
        monthlyBudget={2000}
        monthlyExpense={500}
        monthlyExpenseTrend={[]}
        monthlyBudgetTrend={[]}
        categoryMap={{ 'cat-food': { id: 'cat-food', name: 'Food' } }}
        paymentMap={{ 'pm-cash': { id: 'pm-cash', name: 'Cash' } }}
        onOpenTransaction={onOpenTransaction}
      />
    );

    fireEvent.click(screen.getByTitle('Click to inspect Food'));
    const drilldownBtn = screen.getByRole('button', { name: /Groceries/i });
    fireEvent.click(drilldownBtn);
    expect(onOpenTransaction).toHaveBeenCalledTimes(1);
  });
});
