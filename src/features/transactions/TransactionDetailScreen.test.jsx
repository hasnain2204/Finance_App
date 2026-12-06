import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { TransactionDetailScreen } from './TransactionDetailScreen';

describe('TransactionDetailScreen', () => {
  it('keeps expense summary, details, and both actions in one layout', () => {
    const onEditTransaction = vi.fn();
    const onRequestDelete = vi.fn();
    const { container } = render(
      <TransactionDetailScreen
        selectedTransaction={{
          id: 'tx-1',
          historyType: 'expense',
          categoryId: 'cat-food',
          paymentMethodId: 'pm-cash',
          amount: 1200,
          date: '2026-12-06',
          title: 'Lunch'
        }}
        categoryMap={{ 'cat-food': { name: 'Food' } }}
        paymentMap={{ 'pm-cash': { name: 'Cash' } }}
        preferences={{ dateFormat: 'DD MMM YYYY' }}
        showDeleteConfirm={false}
        onBack={vi.fn()}
        onEditTransaction={onEditTransaction}
        onEditBudget={vi.fn()}
        onRequestDelete={onRequestDelete}
        onCancelDelete={vi.fn()}
        onConfirmDelete={vi.fn()}
      />
    );

    const layouts = container.querySelectorAll('.transaction-detail-layout');
    expect(layouts).toHaveLength(1);
    expect(layouts[0].querySelector('.detail-summary')).toBeTruthy();
    expect(layouts[0].querySelector('.detail-card')).toBeTruthy();
    expect(within(layouts[0]).getAllByRole('button')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: /Delete/ }));
    expect(onEditTransaction).toHaveBeenCalledOnce();
    expect(onRequestDelete).toHaveBeenCalledOnce();
  });

  it('keeps budget entry information and available actions in one layout', () => {
    const { container } = render(
      <TransactionDetailScreen
        selectedTransaction={{
          id: 'budget-1',
          historyType: 'budget',
          entryType: 'addition',
          amount: 120000,
          previousAmount: 0,
          date: '2026-12-06'
        }}
        categoryMap={{}}
        paymentMap={{}}
        preferences={{ dateFormat: 'DD MMM YYYY' }}
        showDeleteConfirm={false}
        onBack={vi.fn()}
        onEditTransaction={vi.fn()}
        onEditBudget={vi.fn()}
        onRequestDelete={vi.fn()}
        onCancelDelete={vi.fn()}
        onConfirmDelete={vi.fn()}
      />
    );

    const layouts = container.querySelectorAll('.transaction-detail-layout');
    expect(layouts).toHaveLength(1);
    expect(within(layouts[0]).getAllByRole('button')).toHaveLength(2);
  });
});
