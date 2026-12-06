import { formatCurrency } from '../lib/finance';

const ALERT_STORAGE_KEY = 'pws-budget-alerts-sent';

/**
 * Requests browser notification permission when available.
 * @param {typeof Notification | undefined} NotificationApi
 * @returns {Promise<'granted' | 'denied' | 'default' | 'unsupported'>}
 */
export async function requestNotificationPermission(NotificationApi = globalThis.Notification) {
  if (!NotificationApi || typeof NotificationApi.requestPermission !== 'function') {
    return 'unsupported';
  }
  if (NotificationApi.permission === 'granted' || NotificationApi.permission === 'denied') {
    return NotificationApi.permission;
  }
  try {
    return await NotificationApi.requestPermission();
  } catch {
    return 'denied';
  }
}

function readSentFlags(storage) {
  try {
    const raw = storage?.getItem(ALERT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function markSentFlag(storage, key) {
  try {
    const current = readSentFlags(storage);
    current[key] = true;
    storage?.setItem(ALERT_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors for notification dedupe flags
  }
}

/**
 * Checks whether monthly spending crossed 80% or 100% of the active monthly budget
 * and sends at most one local notification per threshold per month.
 */
export function checkAndNotifyBudgetThreshold({
  enabled,
  monthlyExpense,
  monthlyBudget,
  month,
  currency = 'PKR',
  NotificationApi = globalThis.Notification,
  storage = typeof window !== 'undefined' ? window.localStorage : null
}) {
  if (!enabled || !monthlyBudget || monthlyBudget <= 0 || !month) return null;
  if (!NotificationApi || NotificationApi.permission !== 'granted') return null;

  const ratio = Number(monthlyExpense || 0) / Number(monthlyBudget);
  if (ratio < 0.8) return null;

  const thresholdKey = ratio >= 1 ? 'exceeded-100' : 'warning-80';
  const dedupeKey = `${month}:${thresholdKey}`;
  const sent = readSentFlags(storage);
  if (sent[dedupeKey]) return null;

  const title = thresholdKey === 'exceeded-100'
    ? 'Monthly budget exceeded'
    : 'Approaching monthly budget limit';
  const percent = Math.round(ratio * 100);
  const body = thresholdKey === 'exceeded-100'
    ? `You have spent ${formatCurrency(monthlyExpense, currency)} (${percent}% of your ${formatCurrency(monthlyBudget, currency)} budget).`
    : `You have used ${percent}% of your ${formatCurrency(monthlyBudget, currency)} monthly budget.`;

  new NotificationApi(title, { body });
  markSentFlag(storage, dedupeKey);
  return thresholdKey;
}
