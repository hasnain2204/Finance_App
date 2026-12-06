import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  assertBackupAccountBinding,
  assertClearAccountBinding,
  clearCloudFinanceData
} from './accountData';

describe('account data safeguards', () => {
  it('allows account JSON backup only when the device owner matches and no foreign or unbound changes are queued', async () => {
    const database = {
      syncMetadata: { get: vi.fn().mockResolvedValue({ value: 'account-a' }) },
      syncOutbox: {
        toArray: vi.fn().mockResolvedValue([{
          authUserAtWrite: 'account-a',
          ownerUserId: 'account-a',
          status: 'pending'
        }])
      },
      syncConflicts: { toArray: vi.fn().mockResolvedValue([]) }
    };

    await expect(assertBackupAccountBinding({ syncStorage: database }, 'account-a')).resolves.toBe(true);
    await expect(assertBackupAccountBinding({ syncStorage: database }, 'account-b'))
      .rejects.toThrow(/not bound to the signed-in account/i);

    database.syncOutbox.toArray.mockResolvedValue([
      { authUserAtWrite: 'account-b', ownerUserId: 'account-b', status: 'retry' }
    ]);
    await expect(assertBackupAccountBinding({ syncStorage: database }, 'account-a'))
      .rejects.toThrow(/queued finance changes associated with another account/i);
    database.syncOutbox.toArray.mockResolvedValue([
      { authUserAtWrite: 'account-a', status: 'pending' }
    ]);
    await expect(assertBackupAccountBinding({ syncStorage: database }, 'account-a'))
      .rejects.toThrow(/unbound queued finance changes/i);
  });

  it('allows a signed-out device backup without claiming account ownership', async () => {
    await expect(assertBackupAccountBinding({}, null)).resolves.toBe(true);
  });

  it('blocks clearing a device bound to another user or with unbound account-clear data', async () => {
    const database = {
      syncMetadata: { get: vi.fn().mockResolvedValue({ value: 'account-b' }) },
      syncOutbox: { toArray: vi.fn().mockResolvedValue([]) }
    };
    await expect(assertClearAccountBinding({ syncStorage: database }, 'account-a'))
      .rejects.toThrow(/bound to another account/i);

    database.syncMetadata.get.mockResolvedValue({ value: 'account-a' });
    database.syncOutbox.toArray.mockResolvedValue([{ status: 'pending', authUserAtWrite: null }]);
    await expect(assertClearAccountBinding({ syncStorage: database }, 'account-a'))
      .rejects.toThrow(/unbound queued finance changes/i);

    database.syncOutbox.toArray.mockResolvedValue([]);
    await expect(assertClearAccountBinding({ syncStorage: database }, null))
      .rejects.toThrow(/bound to another account/i);

    database.syncConflicts = {
      toArray: vi.fn().mockResolvedValue([{ ownerUserId: 'account-b', status: 'unresolved' }])
    };
    await expect(assertClearAccountBinding({ syncStorage: database }, 'account-a'))
      .rejects.toThrow(/unresolved sync conflict belongs to another account/i);
  });

  it('verifies the authenticated user and invokes the expected-user account clear RPC', async () => {
    const clearCounts = {
      transactions: 3,
      budgetHistory: 0,
      budgets: 0,
      categories: 0,
      paymentMethods: 0,
      preferences: 1,
      syncOperations: 2
    };
    const rpc = vi.fn().mockResolvedValue({ data: clearCounts, error: null });
    const client = {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'account-a' } }, error: null }) },
      rpc
    };

    await expect(clearCloudFinanceData(client, 'account-a')).resolves.toEqual(clearCounts);
    expect(rpc).toHaveBeenCalledWith('pws_clear_finance_data', {
      p_expected_user_id: 'account-a'
    });
    expect(rpc).toHaveBeenCalledTimes(1);

    client.auth.getUser.mockResolvedValue({ data: { user: { id: 'account-b' } }, error: null });
    await expect(clearCloudFinanceData(client, 'account-a')).rejects.toThrow(/account changed/i);
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('surfaces RPC failures instead of reporting success', async () => {
    const client = {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'account-a' } }, error: null }) },
      rpc: vi.fn().mockResolvedValue({ data: null, error: new Error('RPC unavailable') })
    };
    await expect(clearCloudFinanceData(client, 'account-a')).rejects.toThrow('RPC unavailable');
  });

  it('rejects an incomplete RPC response instead of reporting a successful clear', async () => {
    const client = {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'account-a' } }, error: null }) },
      rpc: vi.fn().mockResolvedValue({ data: null, error: null })
    };
    await expect(clearCloudFinanceData(client, 'account-a'))
      .rejects.toThrow(/no complete confirmation/i);
  });

  it('defines an authenticated, auth.uid()-owned clear without deleting Auth users', () => {
    const migration = readFileSync(
      resolve(process.cwd(), 'supabase/migrations/20261207000200_harden_account_finance_clear.sql'),
      'utf8'
    );
    expect(migration).toMatch(/DROP FUNCTION IF EXISTS public\.pws_clear_finance_data\(\)/i);
    expect(migration).toMatch(/FUNCTION public\.pws_clear_finance_data\(p_expected_user_id uuid\)/i);
    expect(migration).toMatch(/v_user_id uuid := auth\.uid\(\)/i);
    expect(migration).toMatch(/p_expected_user_id IS DISTINCT FROM v_user_id/i);
    for (const table of [
      'transactions', 'budget_history', 'budgets', 'categories',
      'payment_methods', 'preferences'
    ]) {
      expect(migration).toMatch(new RegExp(`DELETE FROM public\\.${table} WHERE user_id = v_user_id`, 'i'));
    }
    expect(migration).toMatch(/DELETE FROM private\.finance_sync_operations WHERE user_id = v_user_id/i);
    expect(migration).toMatch(/REVOKE ALL ON FUNCTION public\.pws_clear_finance_data\(uuid\) FROM PUBLIC, anon, authenticated/i);
    expect(migration).toMatch(/GRANT EXECUTE ON FUNCTION public\.pws_clear_finance_data\(uuid\) TO authenticated/i);
    expect(migration).not.toMatch(/DELETE FROM auth\.users/i);
  });
});
