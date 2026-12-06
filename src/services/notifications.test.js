import { describe, it, expect, vi, beforeEach } from 'vitest';
import { checkAndNotifyBudgetThreshold } from './notifications';

describe('local budget notifications', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('triggers an 80% warning notification once per month when enabled and permitted', () => {
    const notifyMock = vi.fn();
    const triggered = checkAndNotifyBudgetThreshold({
      enabled: true,
      monthlyExpense: 8500,
      monthlyBudget: 10000,
      month: '2026-12',
      currency: 'PKR',
      NotificationApi: Object.assign(notifyMock, { permission: 'granted' }),
      storage: window.localStorage
    });

    expect(triggered).toBe('warning-80');
    expect(notifyMock).toHaveBeenCalledTimes(1);

    const second = checkAndNotifyBudgetThreshold({
      enabled: true,
      monthlyExpense: 9000,
      monthlyBudget: 10000,
      month: '2026-12',
      currency: 'PKR',
      NotificationApi: Object.assign(notifyMock, { permission: 'granted' }),
      storage: window.localStorage
    });
    expect(second).toBeNull();
    expect(notifyMock).toHaveBeenCalledTimes(1);
  });

  it('triggers a 100% exceeded notification even after the 80% warning was already sent', () => {
    const notifyMock = vi.fn();
    const Api = Object.assign(notifyMock, { permission: 'granted' });
    checkAndNotifyBudgetThreshold({
      enabled: true,
      monthlyExpense: 8500,
      monthlyBudget: 10000,
      month: '2026-12',
      currency: 'PKR',
      NotificationApi: Api,
      storage: window.localStorage
    });

    const over = checkAndNotifyBudgetThreshold({
      enabled: true,
      monthlyExpense: 10500,
      monthlyBudget: 10000,
      month: '2026-12',
      currency: 'PKR',
      NotificationApi: Api,
      storage: window.localStorage
    });

    expect(over).toBe('exceeded-100');
    expect(notifyMock).toHaveBeenCalledTimes(2);
  });
});
