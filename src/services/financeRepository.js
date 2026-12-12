import { Capacitor } from '@capacitor/core';
import { db, seedDatabase } from '../db/db';
import {
  buildBackupPayload,
  calculateCumulativeBudgetTotal,
  createBudgetHistoryEntry,
  restoreBackupData as writeBackupData
} from '../lib/finance';
import {
  createSyncId,
  getCanonicalSyncId,
  getSyncIdentityReport
} from './syncIdentity';
import { createNativeSqliteAdapter, seedNativeSqliteDatabase } from './nativeSqliteAdapter';
import { importBackupToNativeSqlite } from './nativeBackupMigration';
import { enqueueLocalMutation } from './financeSyncQueue';
import { notesRepository } from './notesRepository';
import { assertClearAccountBinding } from './accountData';

const syncTransactionTables = (database) => [
  database.syncOutbox,
  database.syncMetadata,
  database.syncEntityState
];

export function createFinanceRepository(database, seed, localNotes = notesRepository) {
  const useNativeSqlite = database?.adapterType === 'native-sqlite' || (!database && Capacitor.isNativePlatform());
  database ||= useNativeSqlite ? createNativeSqliteAdapter() : db;
  seed ||= useNativeSqlite ? () => seedNativeSqliteDatabase(database) : seedDatabase;
  const setActiveBudget = async (month, categoryId, amount) => {
    const id = `budget-${month}-${categoryId}`;
    const existing = await database.budgets.get(id);
    if (amount === null) {
      if (existing && id !== 'budget-all-overall') {
        const deletable = existing.syncId ? existing : { ...existing, syncId: createSyncId() };
        if (deletable !== existing) await database.budgets.put(deletable);
        await enqueueLocalMutation(database, { collection: 'budgets', operation: 'delete', record: deletable });
      }
      await database.budgets.delete(id);
    } else {
      const category = categoryId === 'overall' ? null : await database.categories.get(categoryId);
      const nextBudget = {
        ...existing,
        id,
        categoryId,
        month,
        amount,
        syncId: existing?.syncId || createSyncId(),
        ...(categoryId === 'overall'
          ? { syncRole: 'derived' }
          : { categorySyncId: category?.syncId || existing?.categorySyncId || null })
      };
      await database.budgets.put(nextBudget);
      if (id !== 'budget-all-overall') {
        await enqueueLocalMutation(database, { collection: 'budgets', operation: 'upsert', record: nextBudget });
      }
    }
  };

  const recalculateCumulativeBudget = async () => {
    const [allBudgets, allHistory] = await Promise.all([
      database.budgets.toArray(),
      database.budgetHistory.toArray()
    ]);
    const total = calculateCumulativeBudgetTotal(
      allBudgets.filter((budget) => budget.id !== 'budget-all-overall'),
      allHistory
    );
    const existing = await database.budgets.get('budget-all-overall');
    await database.budgets.put({
      ...existing,
      id: 'budget-all-overall',
      categoryId: 'overall',
      month: 'all',
      amount: total,
      syncId: existing?.syncId || createSyncId(),
      syncRole: 'derived'
    });
  };

  const clearSyncState = async (accountUserId = null) => {
    await database.syncOutbox.clear();
    await database.syncConflicts.clear();
    await database.syncEntityState.clear();
    await database.syncMetadata.clear();
    if (accountUserId) {
      await database.syncMetadata.put({
        key: `cloudSyncEnabled:${accountUserId}`,
        value: false,
        updatedAt: new Date().toISOString()
      });
    }
  };

  return {
    syncStorage: database,
    getSyncStorage() { return database; },
    async loadData() {
      await seed();
      const [allTransactions, allCategories, allPaymentMethods, allBudgets, allBudgetHistory, allPreferences,
        syncEntityStates, syncConflicts] = await Promise.all([
        database.transactions.orderBy('date').reverse().toArray(),
        database.categories.orderBy('name').toArray(),
        database.paymentMethods.orderBy('name').toArray(),
        database.budgets.toArray(),
        database.budgetHistory.toArray(),
        database.preferences.get('app'),
        database.syncEntityState.toArray(),
        database.syncConflicts.toArray()
      ]);

      const unresolvedEntities = new Set(syncConflicts
        .filter((conflict) => conflict.status === 'unresolved')
        .flatMap((conflict) => [
          `${conflict.collection}:${conflict.syncId}`,
          ...(conflict.remotePayload?.sync_id
            ? [`${conflict.collection}:${conflict.remotePayload.sync_id}`]
            : [])
        ]));
      const tombstonedEntities = new Set(syncEntityStates
        .filter((state) => state.deletedAt)
        .filter((state) => !unresolvedEntities.has(`${state.collection}:${state.syncId}`))
        .map((state) => `${state.collection}:${state.syncId}`));
      const visible = (collection, records) => records.filter((record) => (
        !tombstonedEntities.has(`${collection}:${record.syncId}`)
      ));
      const transactions = visible('transactions', allTransactions);
      const categories = visible('categories', allCategories);
      const paymentMethods = visible('paymentMethods', allPaymentMethods);
      const budgets = visible('budgets', allBudgets);
      const budgetHistory = visible('budgetHistory', allBudgetHistory);
      const preferences = allPreferences && !tombstonedEntities.has(`preferences:${allPreferences.syncId}`)
        ? allPreferences
        : undefined;

      let loadedBudgets = budgets;
      if (!loadedBudgets.some((budget) => budget.id === 'budget-all-overall')) {
        const total = calculateCumulativeBudgetTotal(loadedBudgets, budgetHistory);
        if (total > 0) {
          const cumulativeBudget = {
            id: 'budget-all-overall',
            categoryId: 'overall',
            month: 'all',
            amount: total,
            syncId: createSyncId(),
            syncRole: 'derived'
          };
          await database.budgets.put(cumulativeBudget);
          loadedBudgets = [...loadedBudgets, cumulativeBudget];
        }
      }

      return {
        transactions,
        categories,
        paymentMethods,
        budgets: loadedBudgets,
        budgetHistory,
        preferences,
        syncIdentityReport: getSyncIdentityReport({
          transactions: allTransactions,
          categories: allCategories,
          paymentMethods: allPaymentMethods,
          budgets: allBudgets,
          budgetHistory: allBudgetHistory,
          preferences: allPreferences ? [allPreferences] : []
        })
      };
    },

    async savePreferences(preferences) {
      return database.transaction('rw', database.preferences, ...syncTransactionTables(database), async () => {
        const existing = await database.preferences.get(preferences.id);
        const nextPreferences = {
          ...preferences,
          syncId: preferences.syncId || existing?.syncId || createSyncId()
        };
        const result = await database.preferences.put(nextPreferences);
        await enqueueLocalMutation(database, {
          collection: 'preferences',
          operation: 'upsert',
          record: nextPreferences
        });
        return result;
      });
    },

    async saveTransaction(id, transaction) {
      return database.transaction(
        'rw',
        database.transactions,
        database.categories,
        database.paymentMethods,
        ...syncTransactionTables(database),
        async () => {
          const [existing, category, paymentMethod] = await Promise.all([
            id ? database.transactions.get(id) : null,
            database.categories.get(transaction.categoryId),
            database.paymentMethods.get(transaction.paymentMethodId)
          ]);
          const nextTransaction = {
            ...transaction,
            syncId: transaction.syncId || existing?.syncId || createSyncId(),
            categorySyncId: category?.syncId || transaction.categorySyncId || null,
            paymentMethodSyncId: paymentMethod?.syncId || transaction.paymentMethodSyncId || null
          };
          if (id) {
            const result = await database.transactions.update(id, nextTransaction);
            if (result) await enqueueLocalMutation(database, {
              collection: 'transactions', operation: 'upsert', record: { ...existing, ...nextTransaction, id }
            });
            return result;
          }
          const createdId = await database.transactions.add(nextTransaction);
          await enqueueLocalMutation(database, {
            collection: 'transactions', operation: 'upsert', record: { ...nextTransaction, id: createdId }
          });
          return createdId;
        }
      );
    },

    async saveBudgetHistory({
      id,
      month,
      budgetCategory,
      date,
      amount,
      description,
      periodType = 'month',
      durationDays = null,
      timestamp = new Date()
    }) {
      await database.transaction('rw', database.budgets, database.budgetHistory, database.categories,
        ...syncTransactionTables(database), async () => {
        const existingHistory = id ? await database.budgetHistory.get(id) : null;
        if (id && !existingHistory) {
          throw new Error('Budget history entry no longer exists.');
        }

        if (existingHistory && existingHistory.entryType !== 'addition') {
          const oldMonth = existingHistory.month;
          const categoryId = existingHistory.categoryId || 'overall';
          const oldMonthBudget = await database.budgets.get(`budget-${oldMonth}-${categoryId}`);
          const historyEntry = {
            ...existingHistory,
            month,
            date,
            amount,
            description: description.trim(),
            createdAt: timestamp.toISOString(),
            syncId: existingHistory.syncId || createSyncId(),
            ...(categoryId === 'overall'
              ? {}
              : {
                  categorySyncId: (await database.categories.get(categoryId))?.syncId ||
                    existingHistory.categorySyncId || null
                })
          };
          if (oldMonth !== month) {
            const oldMonthHistory = await database.budgetHistory
              .where('month').equals(oldMonth)
              .filter((entry) => entry.id !== existingHistory.id && (entry.categoryId || 'overall') === categoryId && entry.entryType !== 'addition')
              .toArray();
            oldMonthHistory.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
            await setActiveBudget(
              oldMonth,
              categoryId,
              oldMonthHistory.length ? oldMonthHistory[0].amount : existingHistory.previousAmount ?? null
            );
          }
          historyEntry.previousAmount = oldMonth === month ? oldMonthBudget?.amount ?? null : null;
          await database.budgetHistory.put(historyEntry);
          await enqueueLocalMutation(database, {
            collection: 'budgetHistory', operation: 'upsert', record: historyEntry
          });
          await setActiveBudget(month, categoryId, amount);
          await recalculateCumulativeBudget();
          return;
        }

        const cumulativeBudget = await database.budgets.get('budget-all-overall');
        const allBudgets = await database.budgets.toArray();
        const allHistory = await database.budgetHistory.toArray();
        const currentTotal = cumulativeBudget?.amount ?? calculateCumulativeBudgetTotal(allBudgets, allHistory);
        const addition = existingHistory
          ? amount - Number(existingHistory.amount || 0)
          : amount;
        const entryTotal = existingHistory
          ? currentTotal - Number(existingHistory.amount || 0)
          : currentTotal;
        const historyEntry = existingHistory
          ? {
              ...existingHistory,
              month,
              categoryId: 'overall',
              date,
              budgetCategory,
              previousAmount: entryTotal,
              amount,
              description: description.trim(),
              periodType: periodType || 'month',
              durationDays: periodType === 'custom_days' ? (durationDays ? Number(durationDays) : null) : null,
              createdAt: timestamp.toISOString(),
              syncId: existingHistory.syncId || createSyncId(),
              entryType: 'addition'
            }
          : {
              ...createBudgetHistoryEntry(month, 'overall', currentTotal, amount, description, date, timestamp),
              syncId: createSyncId(),
              budgetCategory,
              periodType: periodType || 'month',
              durationDays: periodType === 'custom_days' ? (durationDays ? Number(durationDays) : null) : null,
              entryType: 'addition'
            };
        const historyId = await database.budgetHistory[existingHistory ? 'put' : 'add'](historyEntry);
        const savedHistoryEntry = { ...historyEntry, id: historyId };
        await enqueueLocalMutation(database, {
          collection: 'budgetHistory', operation: 'upsert', record: savedHistoryEntry
        });
        await database.budgets.put({
          id: 'budget-all-overall',
          categoryId: 'overall',
          month: 'all',
          amount: currentTotal + addition,
          syncId: cumulativeBudget?.syncId || createSyncId(),
          syncRole: 'derived'
        });
      });
    },

    async deleteTransactionOrBudgetHistory(record) {
      if (record.historyType !== 'budget') {
        await database.transaction('rw', database.transactions, ...syncTransactionTables(database), async () => {
          const transaction = await database.transactions.get(record.id);
          if (!transaction) return;
          const deletable = transaction.syncId ? transaction : { ...transaction, syncId: createSyncId() };
          if (deletable !== transaction) await database.transactions.put(deletable);
          await enqueueLocalMutation(database, {
            collection: 'transactions', operation: 'delete', record: deletable
          });
          await database.transactions.delete(record.id);
        });
        return;
      }

      const categoryId = record.categoryId || 'overall';
      await database.transaction('rw', database.budgets, database.budgetHistory, database.categories,
        ...syncTransactionTables(database), async () => {
        const historyEntry = await database.budgetHistory.get(record.id);
        if (!historyEntry) return;
        if (record.entryType !== 'addition') {
          const remainingHistory = await database.budgetHistory
            .where('month').equals(record.month)
            .filter((historyEntry) => (
              historyEntry.id !== record.id &&
              historyEntry.entryType !== 'addition' &&
              (historyEntry.categoryId || 'overall') === categoryId
            ))
            .toArray();
          remainingHistory.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
          await setActiveBudget(
            record.month,
            categoryId,
            remainingHistory.length ? remainingHistory[0].amount : historyEntry.previousAmount ?? record.previousAmount ?? null
          );
        }
        const deletable = historyEntry.syncId ? historyEntry : { ...historyEntry, syncId: createSyncId() };
        if (deletable !== historyEntry) await database.budgetHistory.put(deletable);
        await enqueueLocalMutation(database, {
          collection: 'budgetHistory', operation: 'delete', record: deletable
        });
        await database.budgetHistory.delete(record.id);
        await recalculateCumulativeBudget();
      });
    },

    createCategory(category) {
      const syncId = getCanonicalSyncId('categories', category.id) || category.syncId || createSyncId();
      return database.transaction('rw', database.categories, ...syncTransactionTables(database), async () => {
        const nextCategory = { ...category, syncId };
        const id = await database.categories.add(nextCategory);
        await enqueueLocalMutation(database, {
          collection: 'categories', operation: 'upsert', record: { ...nextCategory, id }
        });
        return id;
      });
    },

    async updateCategory(id, name) {
      return database.transaction('rw', database.categories, ...syncTransactionTables(database), async () => {
        const existing = await database.categories.get(id);
        if (!existing) return false;
        const nextCategory = { ...existing, name, syncId: existing.syncId || createSyncId() };
        await database.categories.put(nextCategory);
        await enqueueLocalMutation(database, {
          collection: 'categories', operation: 'upsert', record: nextCategory
        });
        return true;
      });
    },

    async deleteCategory(id, fallbackCategoryId = null) {
      return database.transaction(
        'rw',
        database.categories,
        database.transactions,
        database.budgetHistory,
        database.budgets,
        ...syncTransactionTables(database),
        async () => {
          if (fallbackCategoryId && fallbackCategoryId !== id) {
            const fallbackCategory = await database.categories.get(fallbackCategoryId);
            const fallbackSyncId = fallbackCategory?.syncId || null;

            const [txs, entries, existingBudgets, fallbackEntries, fallbackBudgets] = await Promise.all([
              database.transactions.where('categoryId').equals(id).toArray(),
              database.budgetHistory.where('categoryId').equals(id).toArray(),
              database.budgets.where('categoryId').equals(id).toArray(),
              database.budgetHistory.where('categoryId').equals(fallbackCategoryId).toArray(),
              database.budgets.where('categoryId').equals(fallbackCategoryId).toArray()
            ]);
            const sourceBudgetsByMonth = new Map(existingBudgets.map((budget) => [budget.month, budget]));
            const fallbackBudgetsByMonth = new Map(fallbackBudgets.map((budget) => [budget.month, budget]));
            const affectedMonths = new Set([
              ...existingBudgets.map((budget) => budget.month),
              ...entries.filter((entry) => entry.entryType !== 'addition').map((entry) => entry.month)
            ]);
            const mergedHistoryAmounts = new Map();

            for (const month of affectedMonths) {
              const sourceHistory = entries
                .filter((entry) => entry.month === month && entry.entryType !== 'addition')
                .sort((a, b) => String(a.createdAt || a.date || '').localeCompare(String(b.createdAt || b.date || '')));
              const targetHistory = fallbackEntries
                .filter((entry) => entry.month === month && entry.entryType !== 'addition')
                .sort((a, b) => String(a.createdAt || a.date || '').localeCompare(String(b.createdAt || b.date || '')));
              const historyById = new Map([...sourceHistory, ...targetHistory].map((entry) => [entry.id, entry]));
              const orderedHistory = [...historyById.values()].sort((a, b) => (
                String(a.createdAt || a.date || '').localeCompare(String(b.createdAt || b.date || '')) ||
                String(a.id).localeCompare(String(b.id))
              ));
              const initialAmount = (history, budget) => (
                history.length
                  ? Number(history[0].previousAmount || 0)
                  : Number(budget?.amount || 0)
              );
              let sourceAmount = initialAmount(sourceHistory, sourceBudgetsByMonth.get(month));
              let targetAmount = initialAmount(targetHistory, fallbackBudgetsByMonth.get(month));

              for (const entry of orderedHistory) {
                const previousAmount = sourceAmount + targetAmount;
                const nextAmount = entry.amount === null || entry.amount === undefined
                  ? (entry.categoryId === id ? sourceAmount : targetAmount)
                  : Number(entry.amount);
                if (entry.categoryId === id) sourceAmount = nextAmount;
                else targetAmount = nextAmount;
                const updatedEntry = {
                  ...entry,
                  categoryId: fallbackCategoryId,
                  categorySyncId: fallbackSyncId,
                  previousAmount,
                  amount: sourceAmount + targetAmount
                };
                await database.budgetHistory.put(updatedEntry);
                await enqueueLocalMutation(database, {
                  collection: 'budgetHistory', operation: 'upsert', record: updatedEntry
                });
              }
              mergedHistoryAmounts.set(month, sourceAmount + targetAmount);
            }

            for (const tx of txs) {
              const updatedTx = { ...tx, categoryId: fallbackCategoryId, categorySyncId: fallbackSyncId };
              await database.transactions.put(updatedTx);
              await enqueueLocalMutation(database, {
                collection: 'transactions', operation: 'upsert', record: updatedTx
              });
            }

            for (const entry of entries.filter((entry) => entry.entryType === 'addition')) {
              const updatedEntry = { ...entry, categoryId: fallbackCategoryId, categorySyncId: fallbackSyncId };
              await database.budgetHistory.put(updatedEntry);
              await enqueueLocalMutation(database, {
                collection: 'budgetHistory', operation: 'upsert', record: updatedEntry
              });
            }

            for (const b of existingBudgets) {
              const targetId = `budget-${b.month}-${fallbackCategoryId}`;
              const fallbackBudget = fallbackBudgetsByMonth.get(b.month) ||
                await database.budgets.get(targetId);

              if (fallbackBudget) {
                const mergedBudget = {
                  ...fallbackBudget,
                  id: targetId,
                  categoryId: fallbackCategoryId,
                  categorySyncId: fallbackSyncId,
                  amount: mergedHistoryAmounts.get(b.month) ??
                    Number(fallbackBudget.amount || 0) + Number(b.amount || 0),
                  syncId: fallbackBudget.syncId || createSyncId()
                };
                if (fallbackBudget.id !== targetId) await database.budgets.delete(fallbackBudget.id);
                await database.budgets.put(mergedBudget);
                await enqueueLocalMutation(database, {
                  collection: 'budgets', operation: 'upsert', record: mergedBudget
                });
                fallbackBudgetsByMonth.set(b.month, mergedBudget);

                const deletable = b.syncId ? b : { ...b, syncId: createSyncId() };
                if (deletable !== b) await database.budgets.put(deletable);
                await enqueueLocalMutation(database, {
                  collection: 'budgets', operation: 'delete', record: deletable
                });
                await database.budgets.delete(b.id);
                continue;
              }

              const reassignedBudget = {
                ...b,
                id: targetId,
                categoryId: fallbackCategoryId,
                categorySyncId: fallbackSyncId,
                amount: mergedHistoryAmounts.get(b.month) ?? b.amount,
                syncId: b.syncId || createSyncId()
              };
              if (b.id !== targetId) await database.budgets.delete(b.id);
              await database.budgets.put(reassignedBudget);
              await enqueueLocalMutation(database, {
                collection: 'budgets', operation: 'upsert', record: reassignedBudget
              });
              fallbackBudgetsByMonth.set(b.month, reassignedBudget);
            }
          } else {
            const [transaction, historyEntry, budget] = await Promise.all([
              database.transactions.where('categoryId').equals(id).first(),
              database.budgetHistory.where('categoryId').equals(id).first(),
              database.budgets.where('categoryId').equals(id).first()
            ]);
            if (transaction || historyEntry || budget) return false;
          }

          const category = await database.categories.get(id);
          if (category) await enqueueLocalMutation(database, {
            collection: 'categories', operation: 'delete', record: category
          });
          await database.categories.delete(id);
          return true;
        }
      );
    },

    createPaymentMethod(paymentMethod) {
      const syncId = getCanonicalSyncId('paymentMethods', paymentMethod.id) || paymentMethod.syncId || createSyncId();
      return database.transaction('rw', database.paymentMethods, ...syncTransactionTables(database), async () => {
        const nextPaymentMethod = { ...paymentMethod, syncId };
        const id = await database.paymentMethods.add(nextPaymentMethod);
        await enqueueLocalMutation(database, {
          collection: 'paymentMethods', operation: 'upsert', record: { ...nextPaymentMethod, id }
        });
        return id;
      });
    },

    async updatePaymentMethod(id, name) {
      return database.transaction('rw', database.paymentMethods, ...syncTransactionTables(database), async () => {
        const existing = await database.paymentMethods.get(id);
        if (!existing) return false;
        const nextPaymentMethod = { ...existing, name, syncId: existing.syncId || createSyncId() };
        await database.paymentMethods.put(nextPaymentMethod);
        await enqueueLocalMutation(database, {
          collection: 'paymentMethods', operation: 'upsert', record: nextPaymentMethod
        });
        return true;
      });
    },

    async deletePaymentMethod(id, fallbackPaymentMethodId = null) {
      return database.transaction('rw', database.paymentMethods, database.transactions,
        ...syncTransactionTables(database), async () => {
        if (fallbackPaymentMethodId && fallbackPaymentMethodId !== id) {
          const fallbackPm = await database.paymentMethods.get(fallbackPaymentMethodId);
          const fallbackSyncId = fallbackPm?.syncId || null;
          const txs = await database.transactions.where('paymentMethodId').equals(id).toArray();
          for (const tx of txs) {
            const updatedTx = { ...tx, paymentMethodId: fallbackPaymentMethodId, paymentMethodSyncId: fallbackSyncId };
            await database.transactions.put(updatedTx);
            await enqueueLocalMutation(database, {
              collection: 'transactions', operation: 'upsert', record: updatedTx
            });
          }
        } else {
          const transaction = await database.transactions.where('paymentMethodId').equals(id).first();
          if (transaction) return false;
        }
        const paymentMethod = await database.paymentMethods.get(id);
        if (paymentMethod) await enqueueLocalMutation(database, {
          collection: 'paymentMethods', operation: 'delete', record: paymentMethod
        });
        await database.paymentMethods.delete(id);
        return true;
      });
    },

    async reassignBudgetCategory(oldName, newName = 'General') {
      return database.transaction('rw', database.budgetHistory, ...syncTransactionTables(database), async () => {
        const entries = await database.budgetHistory.toArray();
        const matching = entries.filter((entry) => entry.budgetCategory === oldName);
        for (const entry of matching) {
          const updated = { ...entry, budgetCategory: newName };
          await database.budgetHistory.put(updated);
          await enqueueLocalMutation(database, {
            collection: 'budgetHistory', operation: 'upsert', record: updated
          });
        }
        return matching.length;
      });
    },

    async exportBackupPayload({ includeNotes = true } = {}) {
      const data = await database.transaction(
        'r',
        database.transactions,
        database.categories,
        database.paymentMethods,
        database.budgets,
        database.budgetHistory,
        database.preferences,
        async () => {
          const [transactions, categories, paymentMethods, budgets, budgetHistory, preferences] =
            await Promise.all([
              database.transactions.toArray(),
              database.categories.toArray(),
              database.paymentMethods.toArray(),
              database.budgets.toArray(),
              database.budgetHistory.toArray(),
              database.preferences.toArray()
            ]);
          return { transactions, categories, paymentMethods, budgets, budgetHistory, preferences };
        }
      );
      return buildBackupPayload(
        includeNotes ? { ...data, ...localNotes.exportBackupData() } : data,
        { includeNotes }
      );
    },

    async pauseSyncForAccountClear(accountUserId) {
      if (!accountUserId) throw new Error('A signed-in account is required to pause cloud sync.');
      await assertClearAccountBinding({ syncStorage: database }, accountUserId);
      return database.transaction(
        'rw',
        database.syncOutbox,
        database.syncConflicts,
        database.syncEntityState,
        database.syncMetadata,
        async () => {
          await database.syncOutbox.clear();
          await database.syncConflicts.clear();
          await database.syncEntityState.clear();
          await database.syncMetadata.clear();
          await database.syncMetadata.put({
            key: `ownerUserId`,
            value: accountUserId,
            updatedAt: new Date().toISOString()
          });
          await database.syncMetadata.put({
            key: 'initialSyncConfirmed',
            value: false,
            updatedAt: new Date().toISOString()
          });
          await database.syncMetadata.put({
            key: `cloudSyncEnabled:${accountUserId}`,
            value: false,
            updatedAt: new Date().toISOString()
          });
        }
      );
    },

    async clearLocalFinanceData(accountUserId = null) {
      await assertClearAccountBinding({ syncStorage: database }, accountUserId);
      const financeTables = [
        database.transactions,
        database.categories,
        database.paymentMethods,
        database.budgets,
        database.budgetHistory,
        database.preferences
      ];
      const syncTables = [
        database.syncOutbox,
        database.syncConflicts,
        database.syncEntityState,
        database.syncMetadata
      ];
      await database.transaction('rw', ...financeTables, ...syncTables, async () => {
        await Promise.all(financeTables.map((table) => table.clear()));
        await clearSyncState(accountUserId);
      });
      await seed();
      await localNotes.clearAllLocalData();
    },

    restoreBackup(backup, options) {
      if (database.adapterType === 'native-sqlite') {
        return importBackupToNativeSqlite(database, options?.sourceText ?? backup, options);
      }
      return writeBackupData(database, backup);
    },

    async getSyncIdentityReport() {
      const [transactions, categories, paymentMethods, budgets, budgetHistory, preferences] = await Promise.all([
        database.transactions.toArray(),
        database.categories.toArray(),
        database.paymentMethods.toArray(),
        database.budgets.toArray(),
        database.budgetHistory.toArray(),
        database.preferences.toArray()
      ]);
      return getSyncIdentityReport({
        transactions,
        categories,
        paymentMethods,
        budgets,
        budgetHistory,
        preferences
      });
    }
  };
}

export const financeRepository = createFinanceRepository();
