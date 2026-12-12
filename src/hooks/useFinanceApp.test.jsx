import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { checkAndNotifyBudgetThreshold } = vi.hoisted(() => ({
  checkAndNotifyBudgetThreshold: vi.fn()
}));

vi.mock('../services/notifications', () => ({
  checkAndNotifyBudgetThreshold,
  requestNotificationPermission: vi.fn()
}));

import { getLocalDateString } from '../lib/finance';
import { useFinanceApp } from './useFinanceApp';

describe('useFinanceApp', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('checks the edited monthly expense total without counting the previous amount twice', async () => {
    const today = getLocalDateString();
    const repository = {
      loadData: vi.fn(async () => ({
        transactions: [{
          id: 1,
          title: 'Existing expense',
          amount: 7000,
          type: 'expense',
          categoryId: 'other',
          paymentMethodId: 'cash',
          date: today,
          notes: ''
        }],
        categories: [{ id: 'other', name: 'Other', type: 'expense' }],
        paymentMethods: [{ id: 'cash', name: 'Cash' }],
        budgets: [],
        budgetHistory: [],
        preferences: { notificationsEnabled: true }
      })),
      saveTransaction: vi.fn(async () => 1)
    };
    const { result } = renderHook(() => useFinanceApp(repository));

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => {
      result.current.setEditingTransactionId(1);
      result.current.setForm({
        title: 'Updated expense',
        amount: '80',
        categoryId: 'other',
        paymentMethodId: 'cash',
        date: today,
        notes: ''
      });
    });

    await act(async () => {
      await result.current.handleSubmit({ preventDefault: vi.fn() });
    });

    expect(checkAndNotifyBudgetThreshold).toHaveBeenCalledWith(expect.objectContaining({
      monthlyExpense: 80
    }));
  });
});
