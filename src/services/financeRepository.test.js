import { describe, expect, it, vi } from 'vitest';
import { createFinanceRepository } from './financeRepository';
import { isSyncId } from './syncIdentity';

function createTable(initialRows = [], keyField = 'id') {
  let rows = [...initialRows];
  let nextId = Math.max(0, ...rows.map((row) => Number(row.id) || 0)) + 1;

  const matchingRows = (index, value) => rows.filter((row) => row[index] === value);
  const query = (matches) => ({
    first: async () => matches()[0],
    filter: (predicate) => query(() => matches().filter(predicate)),
    toArray: async () => matches()
  });

  const table = {
    add: async (record) => {
      const row = { ...record, ...(keyField === 'id' && record.id === undefined ? { id: nextId++ } : {}) };
      rows.push(row);
      return row.id;
    },
    bulkPut: async (records) => Promise.all(records.map((record) => table.put(record))),
    clear: async () => { rows = []; },
    count: async () => rows.length,
    delete: async (id) => { rows = rows.filter((row) => row[keyField] !== id); },
    get: async (id) => rows.find((row) => row[keyField] === id),
    orderBy: (index) => ({
      reverse: () => ({
        toArray: async () => [...rows].sort((a, b) => String(b[index]).localeCompare(String(a[index])))
      }),
      toArray: async () => [...rows].sort((a, b) => String(a[index]).localeCompare(String(b[index])))
    }),
    put: async (record) => {
      const index = rows.findIndex((row) => row[keyField] === record[keyField]);
      if (index === -1) rows.push(record);
      else rows[index] = record;
      return record[keyField];
    },
    toArray: async () => [...rows],
    update: async (id, changes) => {
      const index = rows.findIndex((row) => row[keyField] === id);
      if (index === -1) return 0;
      rows[index] = { ...rows[index], ...changes };
      return 1;
    },
    where: (index) => ({
      equals: (value) => query(() => matchingRows(index, value))
    }),
    getRows: () => rows
  };
  return table;
}

function createDatabase(initialData = {}) {
  const database = {
    transactions: createTable(initialData.transactions),
    categories: createTable(initialData.categories),
    paymentMethods: createTable(initialData.paymentMethods),
    budgets: createTable(initialData.budgets),
    budgetHistory: createTable(initialData.budgetHistory),
    preferences: createTable(initialData.preferences),
    syncOutbox: createTable(initialData.syncOutbox),
    syncConflicts: createTable(initialData.syncConflicts),
    syncMetadata: createTable(initialData.syncMetadata, 'key'),
    syncEntityState: createTable(initialData.syncEntityState),
    transactionModes: [],
    transaction: async function (mode, ...args) {
      this.transactionModes.push(mode);
      return args.at(-1)();
    }
  };
  return database;
}

describe('finance repository', () => {
  it('seeds and loads collections while materializing a missing cumulative budget', async () => {
    const database = createDatabase({
      transactions: [{ id: 1, date: '2026-10-25', amount: 250, type: 'expense' }],
      budgets: [{ id: 'budget-2026-10-overall', month: '2026-10', categoryId: 'overall', amount: 500 }],
      budgetHistory: [{ id: 1, entryType: 'addition', amount: 250 }]
    });
    const seed = vi.fn();
    const repository = createFinanceRepository(database, seed);

    const loaded = await repository.loadData();

    expect(seed).toHaveBeenCalledOnce();
    expect(loaded.transactions).toHaveLength(1);
    expect(loaded.budgets).toContainEqual(expect.objectContaining({
      id: 'budget-all-overall',
      categoryId: 'overall',
      month: 'all',
      amount: 750,
      syncRole: 'derived'
    }));
    expect(isSyncId(loaded.budgets.find(({ id }) => id === 'budget-all-overall').syncId)).toBe(true);
  });

  it('adds transactions and preserves local and sync IDs when updating a transaction', async () => {
    const existingSyncId = '70000000-0000-4000-8000-000000000001';
    const database = createDatabase({ transactions: [{ id: 14, syncId: existingSyncId, title: 'Old title' }] });
    const repository = createFinanceRepository(database, vi.fn());

    const createdId = await repository.saveTransaction(null, { title: 'New transaction', amount: 1234 });
    const updatedCount = await repository.saveTransaction(14, { title: 'Updated title', amount: 5678 });

    expect(createdId).toBe(15);
    expect(updatedCount).toBe(1);
    expect(database.transactions.getRows()).toContainEqual(expect.objectContaining({
      id: 14,
      syncId: existingSyncId,
      title: 'Updated title',
      amount: 5678
    }));
    expect(isSyncId(database.transactions.getRows().find(({ id }) => id === createdId).syncId)).toBe(true);
  });

  it('saves a budget addition and cumulative total atomically in paisa', async () => {
    const database = createDatabase();
    const repository = createFinanceRepository(database, vi.fn());

    await repository.saveBudgetHistory({
      month: '2026-10',
      budgetCategory: 'Salary',
      date: '2026-10-25',
      amount: 12550,
      description: 'October budget',
      timestamp: new Date('2026-10-25T12:00:00.000Z')
    });

    expect(database.transactionModes).toEqual(['rw']);
    expect(database.budgetHistory.getRows()[0]).toMatchObject({
      month: '2026-10',
      categoryId: 'overall',
      amount: 12550,
      previousAmount: 0,
      budgetCategory: 'Salary',
      entryType: 'addition'
    });
    expect(database.budgets.getRows()).toContainEqual(expect.objectContaining({
      id: 'budget-all-overall',
      categoryId: 'overall',
      month: 'all',
      amount: 12550,
      syncRole: 'derived'
    }));
    expect(isSyncId(database.budgets.getRows().find(({ id }) => id === 'budget-all-overall').syncId)).toBe(true);
  });

  it('deletes budget history and recalculates the cumulative total atomically', async () => {
    const database = createDatabase({
      budgetHistory: [{
        id: 3,
        month: '2026-10',
        categoryId: 'overall',
        date: '2026-10-25',
        amount: 12550,
        entryType: 'addition'
      }],
      budgets: [{
        id: 'budget-all-overall',
        categoryId: 'overall',
        month: 'all',
        amount: 12550
      }]
    });
    const repository = createFinanceRepository(database, vi.fn());

    await repository.deleteTransactionOrBudgetHistory({
      id: 3,
      historyType: 'budget',
      month: '2026-10',
      categoryId: 'overall',
      entryType: 'addition'
    });

    expect(database.transactionModes).toEqual(['rw']);
    expect(database.budgetHistory.getRows()).toEqual([]);
    expect(database.budgets.getRows()).toContainEqual(expect.objectContaining({
      id: 'budget-all-overall',
      categoryId: 'overall',
      month: 'all',
      amount: 0,
      syncRole: 'derived'
    }));
    expect(isSyncId(database.budgets.getRows().find(({ id }) => id === 'budget-all-overall').syncId)).toBe(true);
  });

  it('protects categories referenced by transactions and preserves backup export format', async () => {
    const categorySyncId = '10000000-0000-4000-8000-000000000001';
    const paymentMethodSyncId = '20000000-0000-4000-8000-000000000001';
    const database = createDatabase({
      transactions: [{
        id: 1,
        syncId: '30000000-0000-4000-8000-000000000001',
        categoryId: 'cat-food',
        categorySyncId: categorySyncId,
        paymentMethodId: 'pm-cash',
        paymentMethodSyncId: paymentMethodSyncId
      }],
      categories: [{ id: 'cat-food', syncId: categorySyncId, name: 'Food', type: 'expense' }],
      paymentMethods: [{ id: 'pm-cash', syncId: paymentMethodSyncId, name: 'Cash' }],
      preferences: [{ id: 'app', syncId: '60000000-0000-4000-8000-000000000001', currency: 'PKR' }]
    });
    const repository = createFinanceRepository(database, vi.fn(), {
      exportBackupData: () => ({
        notes: [{ id: 'note-1', title: 'Local note', body: 'Private', updatedAt: '2026-10-25T00:00:00.000Z' }],
        noteRevisions: [{ id: 'note-1-1', noteId: 'note-1', title: 'Older', body: 'Private', createdAt: '2026-10-24T00:00:00.000Z' }],
        noteTemplates: [{ id: 'template-1', name: 'Template' }]
      }),
      clearAllLocalData: vi.fn()
    });

    await expect(repository.deleteCategory('cat-food')).resolves.toBe(false);
    expect(database.categories.getRows()).toHaveLength(1);

    // With fallbackCategoryId, it reassigns transactions and deletes the category
    const generalSyncId = '10000000-0000-4000-8000-000000000099';
    database.categories.add({ id: 'cat-general', syncId: generalSyncId, name: 'General', type: 'expense' });
    await expect(repository.deleteCategory('cat-food', 'cat-general')).resolves.toBe(true);
    expect(database.categories.getRows().some((c) => c.id === 'cat-food')).toBe(false);
    expect(database.transactions.getRows()[0].categoryId).toBe('cat-general');

    const backup = JSON.parse(await repository.exportBackupPayload());
    expect(backup).toMatchObject({
      version: 4,
      transactions: [{
        id: 1,
        syncId: '30000000-0000-4000-8000-000000000001',
        categoryId: 'cat-general',
        categorySyncId: generalSyncId,
        paymentMethodSyncId
      }],
      paymentMethods: [{ id: 'pm-cash', syncId: paymentMethodSyncId }],
      preferences: [{ id: 'app', syncId: '60000000-0000-4000-8000-000000000001' }],
      notes: [{ id: 'note-1', title: 'Local note', body: 'Private', updatedAt: '2026-10-25T00:00:00.000Z' }],
      noteRevisions: [{ id: 'note-1-1', noteId: 'note-1', title: 'Older', body: 'Private', createdAt: '2026-10-24T00:00:00.000Z' }],
      noteTemplates: [{ id: 'template-1', name: 'Template' }]
    });
    expect(backup.exportedAt).toBeTruthy();

    const accountBackup = JSON.parse(await repository.exportBackupPayload({ includeNotes: false }));
    expect(accountBackup).not.toHaveProperty('notes');
    expect(accountBackup).not.toHaveProperty('noteRevisions');
    expect(accountBackup).not.toHaveProperty('noteTemplates');
  });

  it('re-keys a reassigned category budget while preserving its sync identity', async () => {
    const database = createDatabase({
      categories: [
        { id: 'cat-food', syncId: '10000000-0000-4000-8000-000000000001', name: 'Food', type: 'expense' },
        { id: 'cat-general', syncId: '10000000-0000-4000-8000-000000000099', name: 'General', type: 'expense' }
      ],
      budgets: [{
        id: 'budget-2026-10-cat-food',
        syncId: '70000000-0000-4000-8000-000000000001',
        categoryId: 'cat-food',
        categorySyncId: '10000000-0000-4000-8000-000000000001',
        month: '2026-10',
        amount: 50000
      }]
    });
    const repository = createFinanceRepository(database, vi.fn());

    await expect(repository.deleteCategory('cat-food', 'cat-general')).resolves.toBe(true);

    expect(database.budgets.getRows()).toEqual([expect.objectContaining({
      id: 'budget-2026-10-cat-general',
      syncId: '70000000-0000-4000-8000-000000000001',
      categoryId: 'cat-general',
      categorySyncId: '10000000-0000-4000-8000-000000000099',
      amount: 50000
    })]);
  });

  it('merges colliding category budgets and queues deletion of the old sync record', async () => {
    const oldBudgetSyncId = '70000000-0000-4000-8000-000000000001';
    const generalBudgetSyncId = '70000000-0000-4000-8000-000000000099';
    const database = createDatabase({
      categories: [
        { id: 'cat-food', syncId: '10000000-0000-4000-8000-000000000001', name: 'Food', type: 'expense' },
        { id: 'cat-general', syncId: '10000000-0000-4000-8000-000000000099', name: 'General', type: 'expense' }
      ],
      budgets: [
        {
          id: 'budget-2026-10-cat-food',
          syncId: oldBudgetSyncId,
          categoryId: 'cat-food',
          categorySyncId: '10000000-0000-4000-8000-000000000001',
          month: '2026-10',
          amount: 50000
        },
        {
          id: 'budget-2026-10-cat-general',
          syncId: generalBudgetSyncId,
          categoryId: 'cat-general',
          categorySyncId: '10000000-0000-4000-8000-000000000099',
          month: '2026-10',
          amount: 15000
        }
      ],
      budgetHistory: [
        {
          id: 1,
          syncId: '80000000-0000-4000-8000-000000000001',
          month: '2026-10',
          categoryId: 'cat-general',
          date: '2026-10-01',
          createdAt: '2026-10-01T00:00:00.000Z',
          previousAmount: null,
          amount: 15000,
          entryType: 'adjustment'
        },
        {
          id: 2,
          syncId: '80000000-0000-4000-8000-000000000002',
          month: '2026-10',
          categoryId: 'cat-food',
          date: '2026-10-10',
          createdAt: '2026-10-10T00:00:00.000Z',
          previousAmount: null,
          amount: 50000,
          entryType: 'adjustment'
        }
      ]
    });
    const repository = createFinanceRepository(database, vi.fn());

    await expect(repository.deleteCategory('cat-food', 'cat-general')).resolves.toBe(true);

    expect(database.budgets.getRows()).toEqual([expect.objectContaining({
      id: 'budget-2026-10-cat-general',
      syncId: generalBudgetSyncId,
      categoryId: 'cat-general',
      amount: 65000
    })]);
    expect(database.budgetHistory.getRows()).toContainEqual(expect.objectContaining({
      id: 2,
      categoryId: 'cat-general',
      previousAmount: 15000,
      amount: 65000
    }));

    await repository.deleteTransactionOrBudgetHistory({
      id: 2,
      historyType: 'budget',
      month: '2026-10',
      categoryId: 'cat-general',
      entryType: 'adjustment'
    });

    expect(database.budgets.getRows()).toContainEqual(expect.objectContaining({
      id: 'budget-2026-10-cat-general',
      amount: 15000
    }));
    expect(database.syncOutbox.getRows()).toContainEqual(expect.objectContaining({
      collection: 'budgets',
      syncId: oldBudgetSyncId,
      operation: 'delete'
    }));
  });

  it('restores a validated v4 backup while preserving stable identities and references', async () => {
    const database = createDatabase({
      transactions: [{ id: 9, title: 'Replace me' }]
    });
    const repository = createFinanceRepository(database, vi.fn());
    const categorySyncId = '10000000-0000-4000-8000-000000000001';
    const paymentMethodSyncId = '20000000-0000-4000-8000-000000000001';
    const backup = {
      version: 4,
      transactions: [{
        id: 4,
        syncId: '30000000-0000-4000-8000-000000000001',
        title: 'Restored',
        amount: 250,
        type: 'expense',
        categoryId: 'cat-food',
        categorySyncId,
        paymentMethodId: 'pm-cash',
        paymentMethodSyncId,
        date: '2026-10-25',
        notes: ''
      }],
      categories: [{ id: 'cat-food', syncId: categorySyncId, name: 'Food', type: 'expense' }],
      paymentMethods: [{ id: 'pm-cash', syncId: paymentMethodSyncId, name: 'Cash' }],
      budgets: [],
      budgetHistory: [],
      preferences: [{ id: 'app', syncId: '60000000-0000-4000-8000-000000000001', currency: 'PKR' }]
    };

    await repository.restoreBackup(backup);

    expect(database.transactionModes).toEqual(['rw']);
    expect(database.transactions.getRows()).toEqual(backup.transactions);
    expect(database.categories.getRows()[0].syncId).toBe(categorySyncId);
    expect(database.paymentMethods.getRows()[0].syncId).toBe(paymentMethodSyncId);
  });

  it('pauses account sync and clears queued state without clearing finance rows', async () => {
    const database = createDatabase({
      transactions: [{ id: 1, title: 'Keep until cloud clear succeeds' }],
      syncOutbox: [{
        id: 'outbox-1', status: 'pending', authUserAtWrite: 'account-a', ownerUserId: 'account-a'
      }],
      syncConflicts: [{ id: 'conflict-1', status: 'unresolved', ownerUserId: 'account-a' }],
      syncEntityState: [{ id: 'transactions:record-1', revision: 3 }],
      syncMetadata: [
        { key: 'ownerUserId', value: 'account-a' },
        { key: 'initialSyncConfirmed', value: true },
        { key: 'cloudSyncEnabled:account-a', value: true }
      ]
    });
    const repository = createFinanceRepository(database, vi.fn());

    await repository.pauseSyncForAccountClear('account-a');

    expect(database.transactions.getRows()).toEqual([{ id: 1, title: 'Keep until cloud clear succeeds' }]);
    expect(database.syncOutbox.getRows()).toEqual([]);
    expect(database.syncConflicts.getRows()).toEqual([]);
    expect(database.syncEntityState.getRows()).toEqual([]);
    expect(database.syncMetadata.getRows()).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'ownerUserId', value: 'account-a' }),
      expect.objectContaining({ key: 'initialSyncConfirmed', value: false }),
      expect.objectContaining({ key: 'cloudSyncEnabled:account-a', value: false })
    ]));
  });

  it('clears local finance and sync state, disables cloud sync, then reseeds defaults', async () => {
    const database = createDatabase({
      transactions: [{ id: 1 }],
      categories: [{ id: 'custom-category' }],
      paymentMethods: [{ id: 'custom-method' }],
      budgets: [{ id: 'budget-2026-10-overall' }],
      budgetHistory: [{ id: 2 }],
      preferences: [{ id: 'app', currency: 'PKR' }],
      syncOutbox: [{ id: 'outbox-1' }],
      syncConflicts: [{ id: 'conflict-1' }],
      syncEntityState: [{ id: 'entity-1' }],
      syncMetadata: [{ key: 'ownerUserId', value: 'account-a' }]
    });
    const seed = vi.fn();
    const localNotes = { clearAllLocalData: vi.fn(), exportBackupData: vi.fn() };
    const repository = createFinanceRepository(database, seed, localNotes);

    await repository.clearLocalFinanceData('account-a');

    for (const tableName of [
      'transactions', 'categories', 'paymentMethods', 'budgets', 'budgetHistory',
      'preferences', 'syncOutbox', 'syncConflicts', 'syncEntityState'
    ]) {
      expect(database[tableName].getRows()).toEqual([]);
    }
    expect(database.syncMetadata.getRows()).toEqual([expect.objectContaining({
      key: 'cloudSyncEnabled:account-a',
      value: false
    })]);
    expect(database.transactionModes).toEqual(['rw']);
    expect(seed).toHaveBeenCalledOnce();
    expect(localNotes.clearAllLocalData).toHaveBeenCalledOnce();
  });
});
