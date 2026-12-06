export async function assertBackupAccountBinding(repository, userId) {
  if (!userId) return true;

  const database = repository?.syncStorage || repository?.getSyncStorage?.();
  if (!database?.syncMetadata?.get) {
    throw new Error('Unable to verify which cloud account owns this device’s finance data.');
  }
  const owner = await database.syncMetadata.get('ownerUserId');
  if (owner?.value !== userId) {
    throw new Error(
      'This device’s finance data is not bound to the signed-in account. Sign out for a full device backup, or complete the account’s sync preview first.'
    );
  }

  const pending = await database.syncOutbox?.toArray?.() || [];
  const activeQueueStatuses = ['pending', 'retry', 'error', 'syncing'];
  const foreignPending = pending.some((entry) => (
    activeQueueStatuses.includes(entry.status) &&
    ((entry.authUserAtWrite && entry.authUserAtWrite !== userId) ||
      (entry.ownerUserId && entry.ownerUserId !== userId))
  ));
  if (foreignPending) {
    throw new Error(
      'This device has queued finance changes associated with another account. Resolve the account ownership before exporting.'
    );
  }
  const unboundPending = pending.some((entry) => (
    activeQueueStatuses.includes(entry.status) && (!entry.authUserAtWrite || !entry.ownerUserId)
  ));
  if (unboundPending) {
    throw new Error(
      'This device has unbound queued finance changes. Review them before exporting an account backup.'
    );
  }
  return true;
}

export async function assertClearAccountBinding(repository, userId) {
  const database = repository?.syncStorage || repository?.getSyncStorage?.();
  if (!database?.syncMetadata?.get) {
    throw new Error('Unable to verify this device’s finance account binding. No data was cleared.');
  }

  const owner = await database.syncMetadata.get('ownerUserId');
  if (owner?.value && owner.value !== userId) {
    throw new Error('This device is bound to another account. No local or cloud data was cleared.');
  }
  if (userId && owner?.value !== userId) {
    throw new Error('This device is not yet bound to the signed-in account. Review unbound local data before clearing.');
  }

  const activeQueueStatuses = ['pending', 'retry', 'error', 'syncing'];
  const outbox = await database.syncOutbox?.toArray?.() || [];
  const foreignQueued = outbox.some((entry) => (
    activeQueueStatuses.includes(entry.status) &&
    ((entry.authUserAtWrite && entry.authUserAtWrite !== userId) ||
      (entry.ownerUserId && entry.ownerUserId !== userId))
  ));
  if (foreignQueued) {
    throw new Error('Queued finance changes belong to another account. Review them before clearing any data.');
  }
  const conflicts = await database.syncConflicts?.toArray?.() || [];
  const foreignConflict = conflicts.some((conflict) => (
    conflict.status === 'unresolved' && conflict.ownerUserId !== userId
  ));
  if (foreignConflict) {
    throw new Error('An unresolved sync conflict belongs to another account. Review it before clearing any data.');
  }
  const unboundQueued = userId && outbox.some((entry) => (
    activeQueueStatuses.includes(entry.status) && (!entry.authUserAtWrite || !entry.ownerUserId)
  ));
  if (unboundQueued) {
    throw new Error('This device has unbound queued finance changes. Review them before clearing account data.');
  }
  return true;
}

export async function clearCloudFinanceData(client, expectedUserId) {
  if (!client?.auth?.getUser || !client?.rpc) {
    throw new Error('Supabase is not configured. Cloud finance data was not cleared.');
  }
  if (!expectedUserId) {
    throw new Error('Sign in to the account whose cloud finance data you want to clear.');
  }

  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (userData?.user?.id !== expectedUserId) {
    throw new Error('The signed-in account changed. Cloud finance data was not cleared.');
  }

  const { data, error } = await client.rpc('pws_clear_finance_data', {
    p_expected_user_id: expectedUserId
  });
  if (error) throw error;
  const counts = [
    'transactions', 'budgetHistory', 'budgets', 'categories',
    'paymentMethods', 'preferences', 'syncOperations'
  ];
  if (!data || counts.some((key) => !Number.isSafeInteger(data[key]) || data[key] < 0)) {
    throw new Error('The cloud clear RPC returned no complete confirmation. Local finance data was not cleared.');
  }
  return data;
}
