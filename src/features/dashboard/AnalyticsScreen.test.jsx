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

  it('shows full-period radio filters at the top and applies the selection to analytics and the chart', () => {
    const { container } = render(
      <AnalyticsScreen
        transactions={[]}
        totalBudgetPaisa={toPaisa(2000)}
        monthlyBudget={2000}
        monthlyExpense={0}
        monthlyExpenseTrend={[]}
        monthlyBudgetTrend={[]}
        categoryMap={{}}
        paymentMap={{}}
        onOpenTransaction={vi.fn()}
      />
    );

    const monthRadio = screen.getByRole('radio', { name: '1 month' });
    expect(monthRadio.getAttribute('aria-checked')).toBe('true');
    expect(container.querySelector('.analytics-v2').firstElementChild.classList.contains('analytics-range-selector')).toBe(true);
    expect(container.querySelector('.analytics-v2').children[1].classList.contains('analytics-overview')).toBe(true);

    const end = new Date();
    const start = new Date(end);
    const dayOfMonth = start.getDate();
    start.setDate(1);
    start.setMonth(start.getMonth() - 1);
    start.setDate(Math.min(dayOfMonth, new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate()));
    const expectedMonthDays = Math.floor((Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) -
      Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 86_400_000) + 1;
    expect(container.querySelectorAll('.weekly-day-hit')).toHaveLength(expectedMonthDays);

    fireEvent.click(screen.getByRole('radio', { name: '1 week' }));
    expect(container.querySelectorAll('.weekly-day-hit')).toHaveLength(7);
    fireEvent.click(screen.getByRole('radio', { name: '6 months' }));
    expect(container.querySelectorAll('.weekly-day-hit').length).toBeGreaterThan(7);
    fireEvent.click(screen.getByRole('radio', { name: 'All' }));
    expect(screen.getByRole('radio', { name: 'All' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByText('Selected day')).toBeNull();
    expect(container.querySelector('.weekly-readout-date strong')).toBeTruthy();
    expect(container.querySelectorAll('.weekly-readout-pill small')).toHaveLength(0);
    expect(container.querySelector('.weekly-chart-legend').textContent).toContain('Available');
    expect(container.querySelector('.weekly-chart-legend').textContent).toContain('Expense');
  });

  it('filters analytics by a selected custom date range', () => {
    const today = getLocalDateString();
    const lastMonth = getLocalDateString(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1));
    render(
      <AnalyticsScreen
        transactions={[
          { id: 1, type: 'expense', title: 'Current month', amount: 500, date: today },
          { id: 2, type: 'expense', title: 'Previous month', amount: 900, date: `${lastMonth.slice(0, 7)}-01` }
        ]}
        totalBudgetPaisa={toPaisa(2000)}
        monthlyBudget={2000}
        monthlyExpense={0}
        monthlyExpenseTrend={[]}
        monthlyBudgetTrend={[]}
        categoryMap={{}}
        paymentMap={{}}
        onOpenTransaction={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('radio', { name: 'Custom' }));

    expect(screen.getByLabelText('Start date')).toBeTruthy();
    expect(screen.getByLabelText('End date')).toBeTruthy();
    expect(screen.getByText('1 transactions recorded')).toBeTruthy();
  });

  it('removes redundant Pace & Projections, Category Drill-Down, and Behavioral Insights labels', () => {
    const currentMonth = getLocalDateString().slice(0, 7);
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
        onOpenTransaction={vi.fn()}
      />
    );

    expect(screen.getByRole('heading', { name: 'Financial Velocity' })).toBeTruthy();
    expect(screen.queryByText('Pace & Projections')).toBeNull();
    expect(screen.queryByText('Behavioral Insights')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Weekday vs. Weekend Habits' })).toBeTruthy();

    fireEvent.click(screen.getByTitle('Click to inspect Food'));
    expect(screen.queryByText('Category Drill-Down')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Food' })).toBeTruthy();
  });
});
