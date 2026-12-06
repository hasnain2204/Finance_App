import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TransactionsScreen, groupTransactionsByDateBuckets } from './TransactionsScreen';

describe('groupTransactionsByDateBuckets', () => {
  const baseNow = new Date('2026-11-16T12:00:00Z');

  it('correctly partitions transactions into the 4 buckets', () => {
    const items = [
      { id: 'tx-today', date: '2026-11-16', amount: 100 },
      { id: 'tx-3days', date: '2026-11-13', amount: 200 },
      { id: 'tx-2weeks', date: '2026-11-01', amount: 300 },
      { id: 'tx-old', date: '2026-09-10', amount: 400 }
    ];

    const groups = groupTransactionsByDateBuckets(items, baseNow);

    expect(groups.length).toBe(4);
    expect(groups[0].title).toBe('Last 24 Hours');
    expect(groups[0].items.map((i) => i.id)).toEqual(['tx-today']);

    expect(groups[1].title).toBe('Last 7 Days');
    expect(groups[1].items.map((i) => i.id)).toEqual(['tx-3days']);

    expect(groups[2].title).toBe('Last Month');
    expect(groups[2].items.map((i) => i.id)).toEqual(['tx-2weeks']);

    expect(groups[3].title).toBe('Older');
    expect(groups[3].items.map((i) => i.id)).toEqual(['tx-old']);
  });

  it('filters out empty date buckets', () => {
    const items = [
      { id: 'tx-today', date: '2026-11-16', amount: 100 }
    ];

    const groups = groupTransactionsByDateBuckets(items, baseNow);

    expect(groups.length).toBe(1);
    expect(groups[0].title).toBe('Last 24 Hours');
  });

  it('groups a transaction by its selected date, not its creation time', () => {
    const items = [
      {
        id: 'tx-backdated',
        date: '2026-11-01',
        createdAt: '2026-11-16T11:30:00Z',
        amount: 100
      }
    ];

    const groups = groupTransactionsByDateBuckets(items, baseNow);

    expect(groups).toHaveLength(1);
    expect(groups[0].title).toBe('Last Month');
    expect(groups[0].items.map((item) => item.id)).toEqual(['tx-backdated']);
  });
});

describe('TransactionsScreen search and filtering', () => {
  it('filters transactions by search query and entry type pill', () => {
    const history = [
      { id: 1, historyType: 'expense', title: 'Morning Coffee', categoryId: 'cat-food', paymentMethodId: 'pm-cash', amount: 450, date: '2026-12-06' },
      { id: 2, historyType: 'expense', title: 'Uber Ride', categoryId: 'cat-travel', paymentMethodId: 'pm-card', amount: 1200, date: '2026-12-06' },
      { id: 3, historyType: 'budget', entryType: 'addition', budgetCategory: 'Salary', description: 'Monthly Deposit', amount: 5000000, date: '2026-12-06' }
    ];
    const onOpenTransaction = vi.fn();
    const { container } = render(
      <TransactionsScreen
        transactionHistory={history}
        categoryMap={{ 'cat-food': { id: 'cat-food', name: 'Food' }, 'cat-travel': { id: 'cat-travel', name: 'Transport' } }}
        paymentMap={{ 'pm-cash': { id: 'pm-cash', name: 'Cash' }, 'pm-card': { id: 'pm-card', name: 'Card' } }}
        dateFormat="DD MMM YYYY"
        onOpenAddExpense={vi.fn()}
        onOpenBudget={vi.fn()}
        onOpenTransaction={onOpenTransaction}
      />
    );

    const filterBar = container.querySelector('.transactions-filter-bar');
    expect(filterBar.firstElementChild.classList.contains('transactions-filter-row')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Filter by category' }));
    fireEvent.click(screen.getByRole('option', { name: 'Transport' }));
    expect(screen.getByText(/Uber Ride/)).toBeTruthy();
    expect(screen.queryByText(/Morning Coffee/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Filter by category' }));
    fireEvent.click(screen.getByRole('option', { name: 'All categories' }));

    const searchInput = screen.getByRole('searchbox', { name: /Search transactions/i });
    fireEvent.change(searchInput, { target: { value: 'Coffee' } });
    expect(screen.getByText(/Morning Coffee/)).toBeTruthy();
    expect(screen.queryByText(/Uber Ride/)).toBeNull();

    fireEvent.change(searchInput, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Budg' }));
    expect(screen.getByText('Salary')).toBeTruthy();
    expect(screen.queryByText(/Morning Coffee/)).toBeNull();
    expect(screen.queryByText('Transaction history')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    fireEvent.click(screen.getByRole('button', { name: 'View Morning Coffee transaction' }));
    expect(onOpenTransaction).toHaveBeenCalledWith(history[0]);
  });
});
