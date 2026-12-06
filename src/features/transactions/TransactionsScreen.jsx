import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, WalletCards, X } from 'lucide-react';
import { EmptyState } from '../../components/ui';
import { HistoryItem } from './HistoryItem';
import { getLocalDateString } from '../../lib/finance';

export function groupTransactionsByDateBuckets(items, now = new Date()) {
  const buckets = {
    last24Hours: [],
    last7Days: [],
    lastMonth: [],
    older: []
  };

  const todayStr = getLocalDateString(now);
  const nowMs = now.getTime();
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;
  const SEVEN_DAYS_MS = 7 * ONE_DAY_MS;
  const THIRTY_DAYS_MS = 30 * ONE_DAY_MS;

  for (const entry of items) {
    let entryDateMs = null;
    if (entry.date) {
      const parsed = new Date(`${entry.date}T12:00:00`).getTime();
      if (!isNaN(parsed)) entryDateMs = parsed;
    }
    if (entryDateMs === null && entry.createdAt) {
      const parsed = new Date(entry.createdAt).getTime();
      if (!isNaN(parsed)) entryDateMs = parsed;
    }

    if (entryDateMs === null) {
      buckets.older.push(entry);
      continue;
    }

    const diffMs = nowMs - entryDateMs;

    if (diffMs <= ONE_DAY_MS || (entry.date && entry.date === todayStr)) {
      buckets.last24Hours.push(entry);
    } else if (diffMs <= SEVEN_DAYS_MS) {
      buckets.last7Days.push(entry);
    } else if (diffMs <= THIRTY_DAYS_MS) {
      buckets.lastMonth.push(entry);
    } else {
      buckets.older.push(entry);
    }
  }

  return [
    { id: 'last-24-hours', title: 'Last 24 Hours', items: buckets.last24Hours },
    { id: 'last-7-days', title: 'Last 7 Days', items: buckets.last7Days },
    { id: 'last-month', title: 'Last Month', items: buckets.lastMonth },
    { id: 'older', title: 'Older', items: buckets.older }
  ].filter((group) => group.items.length > 0);
}

export function TransactionsScreen({
  transactionHistory,
  categoryMap,
  paymentMap,
  dateFormat,
  onOpenAddExpense,
  onOpenBudget,
  onOpenTransaction
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  useEffect(() => {
    // After 2s, expand horizontally from left to right
    const expandTimer = setTimeout(() => {
      setIsExpanded(true);
    }, 2000);

    // Keep in full form for 10s (2s wait + 10s full form = 12s total), then automatically return to original form
    const collapseTimer = setTimeout(() => {
      setIsExpanded(false);
    }, 12000);

    return () => {
      clearTimeout(expandTimer);
      clearTimeout(collapseTimer);
    };
  }, []);

  const availableCategories = useMemo(() => {
    const ids = new Set();
    for (const entry of transactionHistory) {
      if (entry.historyType === 'expense' && entry.categoryId) {
        ids.add(entry.categoryId);
      }
    }
    return [...ids]
      .map((id) => ({ id, name: categoryMap[id]?.name || 'Other' }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [transactionHistory, categoryMap]);

  const filteredHistory = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return transactionHistory.filter((entry) => {
      if (typeFilter === 'expense' && entry.historyType !== 'expense') return false;
      if (typeFilter === 'budget' && entry.historyType !== 'budget') return false;
      if (categoryFilter !== 'all' && (entry.historyType !== 'expense' || entry.categoryId !== categoryFilter)) {
        return false;
      }
      if (!query) return true;
      const categoryName = categoryMap[entry.categoryId]?.name || '';
      const paymentName = paymentMap[entry.paymentMethodId]?.name || '';
      const searchable = [
        entry.title,
        entry.description,
        entry.budgetCategory,
        entry.notes,
        categoryName,
        paymentName
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return searchable.includes(query);
    });
  }, [transactionHistory, typeFilter, categoryFilter, searchQuery, categoryMap, paymentMap]);

  const dateGroups = useMemo(
    () => groupTransactionsByDateBuckets(filteredHistory),
    [filteredHistory]
  );

  const hasActiveFilters = Boolean(searchQuery.trim()) || typeFilter !== 'all' || categoryFilter !== 'all';

  return (
    <div className="stacked-blocks transactions-view-shell">
      <div className="screen-page-header">
        <h2 className="screen-page-title">Transaction history</h2>
      </div>

      {transactionHistory.length > 0 ? (
        <section className="transactions-filter-bar" aria-label="Search and filter transactions">
          <div className="transactions-search-box">
            <Search size={16} className="transactions-search-icon" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search title, category, method…"
              aria-label="Search transactions"
            />
            {searchQuery ? (
              <button
                type="button"
                className="transactions-search-clear"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            ) : null}
          </div>

          <div className="transactions-filter-row">
            <div className="transactions-type-pills" role="group" aria-label="Filter by entry type">
              {[
                { key: 'all', label: 'All' },
                { key: 'expense', label: 'Expenses' },
                { key: 'budget', label: 'Budgets' }
              ].map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  className={`range-pill ${typeFilter === pill.key ? 'active' : ''}`}
                  onClick={() => {
                    setTypeFilter(pill.key);
                    if (pill.key === 'budget') setCategoryFilter('all');
                  }}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {availableCategories.length > 0 && typeFilter !== 'budget' ? (
              <select
                className="transactions-category-select"
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
                aria-label="Filter by category"
              >
                <option value="all">All categories</option>
                {availableCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
              </select>
            ) : null}
          </div>
        </section>
      ) : null}

      {dateGroups.length === 0 ? (
        <div className="transaction-empty-card">
          <EmptyState>
            {hasActiveFilters ? (
              <div className="transactions-empty-filtered">
                <span>No transactions match your filters.</span>
                <button
                  type="button"
                  className="link-button"
                  onClick={() => {
                    setSearchQuery('');
                    setTypeFilter('all');
                    setCategoryFilter('all');
                  }}
                >
                  Clear filters
                </button>
              </div>
            ) : (
              'No transactions yet.'
            )}
          </EmptyState>
        </div>
      ) : (
        <div className="transaction-groups">
          {dateGroups.map((group) => (
            <section key={group.id} className="transaction-date-group" aria-label={group.title}>
              <div className="transaction-date-group-header">
                <h3 className="transaction-date-group-title">{group.title}</h3>
                <span className="transaction-date-group-badge">
                  {group.items.length}
                </span>
              </div>
              <div className="transaction-group-card">
                {group.items.map((entry) => (
                  <HistoryItem
                    key={`${entry.historyType}-${entry.id}`}
                    entry={entry}
                    categoryMap={categoryMap}
                    paymentMap={paymentMap}
                    dateFormat={dateFormat}
                    onOpen={onOpenTransaction}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <div className="floating-action-group" aria-label="Quick actions">
        <button
          type="button"
          className={`fab-button ${isExpanded ? 'is-expanded' : ''}`}
          onClick={onOpenAddExpense}
          aria-label="Add expense"
          title="Add Expense"
        >
          <Plus size={22} strokeWidth={2.4} className="fab-icon" />
          <span className="fab-label">Add Expense</span>
        </button>

        <button
          type="button"
          className={`fab-button fab-budget-button ${isExpanded ? 'is-expanded' : ''}`}
          onClick={onOpenBudget}
          aria-label="Add to budget"
          title="Add Budget"
        >
          <WalletCards size={20} strokeWidth={2.2} className="fab-icon" />
          <span className="fab-label">Add Budget</span>
        </button>
      </div>
    </div>
  );
}
