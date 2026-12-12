import { beforeEach, describe, expect, it, vi } from 'vitest';

const { initializeNativeSqlite, nativeDatabase } = vi.hoisted(() => {
  const connection = {
    beginTransaction: vi.fn(async () => ({})),
    commitTransaction: vi.fn(async () => ({})),
    rollbackTransaction: vi.fn(async () => ({})),
    run: vi.fn(async () => ({ changes: { lastId: 19 } })),
    query: vi.fn(async () => ({ values: [] }))
  };
  return {
    nativeDatabase: connection,
    initializeNativeSqlite: vi.fn(async () => ({ database: connection }))
  };
});

vi.mock('./nativeSqlite', () => ({ initializeNativeSqlite }));

import { createNativeSqliteAdapter } from './nativeSqliteAdapter';

describe('native SQLite Dexie adapter transaction bridge', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('commits repository transaction callbacks through Capacitor SQLite', async () => {
    const database = createNativeSqliteAdapter();

    await database.transaction('rw', database.transactions, async () => {
      await database.transactions.clear();
    });

    expect(nativeDatabase.beginTransaction).toHaveBeenCalledOnce();
    expect(nativeDatabase.run).toHaveBeenCalledWith('DELETE FROM transactions', [], false, 'no');
    expect(nativeDatabase.commitTransaction).toHaveBeenCalledOnce();
    expect(nativeDatabase.rollbackTransaction).not.toHaveBeenCalled();
  });

  it('rolls back a failed repository transaction callback', async () => {
    const database = createNativeSqliteAdapter();
    const failure = new Error('write failed');

    await expect(database.transaction('rw', database.transactions, async () => {
      await database.transactions.clear();
      throw failure;
    })).rejects.toBe(failure);

    expect(nativeDatabase.beginTransaction).toHaveBeenCalledOnce();
    expect(nativeDatabase.rollbackTransaction).toHaveBeenCalledOnce();
    expect(nativeDatabase.commitTransaction).not.toHaveBeenCalled();
  });

  it('requests an inserted local ID for autoincrement collections', async () => {
    const database = createNativeSqliteAdapter();

    const id = await database.transactions.add({
      syncId: '88000000-0000-4000-8000-000000000001',
      title: 'Adapter check',
      amount: 100,
      type: 'expense',
      categoryId: 'cat-food',
      date: '2026-10-25'
    });

    expect(id).toBe(19);
    expect(nativeDatabase.run).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO transactions'),
      expect.any(Array),
      true,
      'last'
    );
  });

  it('stores an outbox payload durably inside the same SQLite transaction', async () => {
    const database = createNativeSqliteAdapter();
    const entry = {
      id: '99000000-0000-4000-8000-000000000001',
      idempotencyKey: '99000000-0000-4000-8000-000000000001',
      collection: 'transactions',
      syncId: '88000000-0000-4000-8000-000000000001',
      operation: 'upsert',
      ownerUserId: null,
      authUserAtWrite: null,
      baseRevision: null,
      payload: { amount: 1250, title: 'Paisa stays integer' },
      createdAt: '2026-10-26T00:00:00.000Z',
      updatedAt: '2026-10-26T00:00:00.000Z',
      attempts: 0,
      nextAttemptAt: null,
      status: 'pending',
      lastError: null
    };
    await database.transaction('rw', database.transactions, database.syncOutbox, async () => {
      await database.transactions.add({
        id: 1, syncId: entry.syncId, title: entry.payload.title, amount: entry.payload.amount,
        type: 'expense', categoryId: 'cat-food', date: '2026-10-26'
      });
      await database.syncOutbox.add(entry);
    });

    const outboxCall = nativeDatabase.run.mock.calls.find(([sql]) => sql.includes('INSERT INTO sync_outbox'));
    expect(outboxCall[0]).toContain('payload_json');
    expect(outboxCall[1]).toContain(JSON.stringify(entry.payload));
    expect(outboxCall[2]).toBe(false);
    expect(nativeDatabase.commitTransaction).toHaveBeenCalledOnce();
  });

  it('round-trips extended language, theme, defaults, and ordering preferences', async () => {
    const database = createNativeSqliteAdapter();
    nativeDatabase.query.mockResolvedValueOnce({ values: [{
      id: 'app',
      sync_id: '88000000-0000-4000-8000-000000000001',
      currency: 'PKR',
      light_mode: 0,
      theme: 'dark',
      default_category_id: 'food',
      default_payment_method_id: 'cash',
      default_budget_type_id: 'salary',
      category_order_json: '["food","travel"]',
      payment_method_order_json: '["cash","card"]',
      budget_types_json: '[{"id":"salary","name":"Salary"}]',
      language: 'ur'
    }] });

    await database.preferences.put({
      id: 'app',
      syncId: '88000000-0000-4000-8000-000000000001',
      currency: 'PKR',
      lightMode: false,
      theme: 'dark',
      defaultCategoryId: 'food',
      defaultPaymentMethodId: 'cash',
      defaultBudgetTypeId: 'salary',
      categoryOrder: ['food', 'travel'],
      paymentMethodOrder: ['cash', 'card'],
      budgetTypes: [{ id: 'salary', name: 'Salary' }],
      language: 'ur'
    });

    const write = nativeDatabase.run.mock.calls.find(([sql]) => sql.includes('INSERT INTO preferences'));
    expect(write[0]).toContain('category_order_json');
    expect(write[0]).toContain('language');
    expect(write[1]).toContain('["food","travel"]');
    expect(write[1]).toContain('ur');

    const restored = await database.preferences.get('app');
    expect(restored).toMatchObject({
      theme: 'dark',
      defaultCategoryId: 'food',
      defaultPaymentMethodId: 'cash',
      defaultBudgetTypeId: 'salary',
      categoryOrder: ['food', 'travel'],
      paymentMethodOrder: ['cash', 'card'],
      budgetTypes: [{ id: 'salary', name: 'Salary' }],
      language: 'ur'
    });
  });
});
