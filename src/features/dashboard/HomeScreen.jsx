import { useEffect, useMemo, useRef } from 'react';
import { Plus, Zap } from 'lucide-react';
import {
  calculateFinanceDashboard,
  calculateSpendingVelocity,
  formatCurrency,
  getSmartGreeting
} from '../../lib/finance';
import { Panel, PanelHeader, EmptyState } from '../../components/ui';
import { HistoryItem } from '../transactions/HistoryItem';
import { WeeklyTrendChart } from './WeeklyTrendChart';

export function HomeScreen({
  preferences,
  budgets,
  budgetHistory = [],
  totalBudgetPaisa,
  transactions,
  weeklySpending,
  transactionHistory,
  categoryMap,
  paymentMap,
  onOpenAddExpense,
  onOpenBudget,
  onOpenTransactions,
  onOpenTransaction
}) {
  const heroRef = useRef(null);
  const dockRef = useRef(null);
  const dockButtonRef = useRef(null);
  const isDockVisibleRef = useRef(false);

  useEffect(() => {
    let rafId = null;

    const applyDockVisibility = (visible) => {
      if (isDockVisibleRef.current === visible) return;
      isDockVisibleRef.current = visible;
      const dockNode = dockRef.current;
      if (dockNode) {
        dockNode.classList.toggle('is-visible', visible);
        dockNode.setAttribute('aria-hidden', visible ? 'false' : 'true');
      }
      if (dockButtonRef.current) {
        dockButtonRef.current.tabIndex = visible ? 0 : -1;
      }
    };

    const measureScroll = () => {
      rafId = null;
      const node = heroRef.current;
      if (!node) return;
      const { bottom } = node.getBoundingClientRect();
      // Wide hysteresis band + ref-only DOM class update eliminates scroll re-renders & flicker
      const nextVisible = isDockVisibleRef.current ? bottom < 84 : bottom <= 16;
      applyDockVisibility(nextVisible);
    };

    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(measureScroll);
    };

    const appShell = document.querySelector('.app-shell');
    window.addEventListener('scroll', handleScroll, { passive: true });
    if (appShell) appShell.addEventListener('scroll', handleScroll, { passive: true });
    measureScroll();

    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (appShell) appShell.removeEventListener('scroll', handleScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const { displayedBudget, remainingBudget: availableBalance, monthlyExpense } = useMemo(() => {
    return calculateFinanceDashboard({
      budgetHistory,
      budgets,
      transactions,
      currentDate: new Date()
    });
  }, [budgetHistory, budgets, transactions]);

  const velocity = useMemo(() => {
    return calculateSpendingVelocity({
      transactions,
      monthlyExpense,
      overallBudget: displayedBudget
    });
  }, [transactions, monthlyExpense, displayedBudget]);

  const budgetUsedPercent = displayedBudget && displayedBudget > 0
    ? Math.min(100, Math.round((monthlyExpense / displayedBudget) * 100))
    : 0;
  const isOverBudget = Boolean(displayedBudget && displayedBudget > 0 && monthlyExpense > displayedBudget);

  return (
    <div className="home-dashboard">
      <div
        ref={dockRef}
        className="compact-hero-dock"
        aria-hidden="true"
      >
        <div className="compact-sticky-stats" aria-label="Pinned balance summary">
          <div className="compact-stat-item">
            <span className="compact-stat-label">Available</span>
            {availableBalance === null ? (
              <strong className="compact-stat-value">Not set</strong>
            ) : (
              <strong className={`compact-stat-value ${availableBalance < 0 ? 'expense' : ''}`}>
                {formatCurrency(availableBalance)}
              </strong>
            )}
          </div>
          <div className="compact-stat-divider" aria-hidden="true" />
          <div className="compact-stat-item">
            <span className="compact-stat-label">Budget</span>
            <strong className="compact-stat-value">
              {displayedBudget === null ? 'Not set' : formatCurrency(displayedBudget)}
            </strong>
          </div>
          <div className="compact-stat-divider" aria-hidden="true" />
          <div className="compact-stat-item">
            <span className="compact-stat-label">Expenses</span>
            <strong className="compact-stat-value">
              {formatCurrency(monthlyExpense)}
            </strong>
          </div>
        </div>
        <button
          ref={dockButtonRef}
          type="button"
          className="compact-dock-add"
          onClick={onOpenAddExpense}
          tabIndex={-1}
          aria-label="Quick add transaction"
          title="Add Transaction"
        >
          <Plus size={16} />
        </button>
      </div>

      <section className="home-heading-meta">
        <h2>{`${getSmartGreeting()}, ${preferences?.name || 'User'}`}</h2>
        <p>{new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
      </section>

      <section
        ref={heroRef}
        className="hero-panel home-summary-card"
        aria-label="Financial summary overview"
      >
        <div className="expanded-hero-content">
          <div className="home-balance">
            <span>Available balance</span>
            {availableBalance === null ? (
              <button type="button" className="home-budget-prompt" onClick={onOpenBudget}>
                Add to budget
              </button>
            ) : (
              <strong className={availableBalance < 0 ? 'expense' : ''}>
                {formatCurrency(availableBalance)}
              </strong>
            )}
          </div>

          <div className="home-summary-metrics">
            <div className="home-summary-metric home-budget-metric">
              <span>Budget</span>
              <strong>{displayedBudget === null ? 'Not set' : formatCurrency(displayedBudget)}</strong>
            </div>
            <div className="home-summary-metric home-expense-metric">
              <span>Total expenses</span>
              <strong>{formatCurrency(monthlyExpense)}</strong>
            </div>
          </div>

          {displayedBudget !== null && displayedBudget > 0 ? (
            <div className="home-budget-progress-wrap" aria-label="Monthly budget progress">
              <div className="home-budget-progress-header">
                <span>Monthly budget usage</span>
                <strong className={isOverBudget ? 'expense' : ''}>{budgetUsedPercent}%</strong>
              </div>
              <div className={`home-budget-progress-track ${isOverBudget ? 'is-over' : ''}`}>
                <span
                  className="home-budget-progress-fill"
                  style={{ transform: `scaleX(${budgetUsedPercent / 100})` }}
                />
              </div>
            </div>
          ) : null}

          <div className="home-velocity-card" aria-label="Spending pace and projection">
            <div className="home-velocity-row">
              <span className="home-velocity-label">
                <Zap size={13} className="home-velocity-icon" /> Daily Pace
              </span>
              <span className={`status-pill ${velocity.status}`}>{velocity.label}</span>
            </div>
            <div className="home-velocity-metrics">
              <strong>{formatCurrency(velocity.dailyAverage)} <small>/ day</small></strong>
              <span>{velocity.message}</span>
            </div>
            {velocity.safeDailyLimit !== null && velocity.safeDailyLimit > 0 ? (
              <div className="home-velocity-safe-limit">
                Safe Daily Limit: <strong>{formatCurrency(velocity.safeDailyLimit)}</strong> / day
              </div>
            ) : null}
          </div>

          <button
            type="button"
            className="primary-action full hero-add-button"
            onClick={onOpenAddExpense}
          >
            <Plus size={16} /> Add Transaction
          </button>
        </div>
      </section>

      <Panel className="home-chart-card">
        <PanelHeader>
          <h2>Weekly Analysis</h2>
        </PanelHeader>
        <WeeklyTrendChart weeklySpending={weeklySpending} dateFormat={preferences?.dateFormat} />
      </Panel>

      <Panel className="home-recent-card">
        <PanelHeader>
          <h2>Recent transactions</h2>
          <button type="button" className="link-button" onClick={onOpenTransactions}>View All</button>
        </PanelHeader>

        <div className="transaction-list compact">
          {transactionHistory.length === 0 ? (
            <EmptyState>No transactions yet.</EmptyState>
          ) : (
            transactionHistory.slice(0, 4).map((entry) => (
              <HistoryItem
                key={`${entry.historyType}-${entry.id}`}
                entry={entry}
                categoryMap={categoryMap}
                paymentMap={paymentMap}
                dateFormat={preferences?.dateFormat}
                onOpen={onOpenTransaction}
              />
            ))
          )}
        </div>
      </Panel>
    </div>
  );
}
