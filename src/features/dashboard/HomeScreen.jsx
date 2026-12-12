import { useEffect, useMemo, useRef } from 'react';
import { Plus } from 'lucide-react';
import {
  calculateFinanceDashboard,
  calculateSpendingVelocity,
  formatCurrency,
  getSmartGreeting
} from '../../lib/finance';
import { Panel, PanelHeader, EmptyState } from '../../components/ui';
import { HistoryItem } from '../transactions/HistoryItem';
import { WeeklyTrendChart } from './WeeklyTrendChart';
import { useI18n } from '../../i18n';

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
  const { t, locale } = useI18n();
  const heroRef = useRef(null);
  const dockRef = useRef(null);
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
    ? Math.round((monthlyExpense / displayedBudget) * 100)
    : null;
  const waveUsagePercent = budgetUsedPercent === null
    ? 0
    : Math.min(100, Math.max(0, budgetUsedPercent));
  const isOverBudget = Boolean(displayedBudget && displayedBudget > 0 && monthlyExpense > displayedBudget);

  return (
    <div className="home-dashboard">
      <div
        ref={dockRef}
        className="compact-hero-dock"
        aria-hidden="true"
      >
        <div className="compact-sticky-stats" aria-label={t('Pinned balance summary')}>
          <div className="compact-stat-item">
            <span className="compact-stat-label">{t('Available')}</span>
            {availableBalance === null ? (
              <strong className="compact-stat-value">{t('Not set')}</strong>
            ) : (
              <strong className={`compact-stat-value ${availableBalance < 0 ? 'expense' : ''}`}>
                {formatCurrency(availableBalance)}
              </strong>
            )}
          </div>
          <div className="compact-stat-divider" aria-hidden="true" />
          <div className="compact-stat-item">
            <span className="compact-stat-label">{t('Budget')}</span>
            <strong className="compact-stat-value">
              {displayedBudget === null ? t('Not set') : formatCurrency(displayedBudget)}
            </strong>
          </div>
          <div className="compact-stat-divider" aria-hidden="true" />
          <div className="compact-stat-item">
            <span className="compact-stat-label">{t('Expenses')}</span>
            <strong className="compact-stat-value">
              {formatCurrency(monthlyExpense)}
            </strong>
          </div>
          <div className="compact-stat-divider" aria-hidden="true" />
          <div className="compact-stat-item">
            <span className="compact-stat-label">{t('Usage')}</span>
            <strong className="compact-stat-value">
              {budgetUsedPercent === null ? '—' : `${budgetUsedPercent}%`}
            </strong>
          </div>
        </div>
      </div>

      <section className="home-heading-meta">
        <h2>{`${t(getSmartGreeting())}, ${preferences?.name || t('User')}`}</h2>
        <p>{new Date().toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
      </section>

      <section
        ref={heroRef}
        className="hero-panel home-summary-card"
        aria-label={t('Financial summary overview')}
      >
        <div className="expanded-hero-content">
          <div className="home-balance">
            <span>{t('Available balance')}</span>
            {availableBalance === null ? (
              <button type="button" className="home-budget-prompt" onClick={onOpenBudget}>
                {t('Add to budget')}
              </button>
            ) : (
              <strong className={availableBalance < 0 ? 'expense' : ''}>
                {formatCurrency(availableBalance)}
              </strong>
            )}
          </div>

          <div className="home-summary-metrics">
            <div className="home-summary-metric home-budget-metric">
              <span>{t('Budget')}</span>
              <strong>{displayedBudget === null ? t('Not set') : formatCurrency(displayedBudget)}</strong>
            </div>
            <div className="home-summary-metric home-expense-metric">
              <span>{t('Total expenses')}</span>
              <strong>{formatCurrency(monthlyExpense)}</strong>
            </div>
            <div className="home-summary-metric home-usage-metric">
              <span>{t('Budget usage')}</span>
              <strong className={isOverBudget ? 'expense' : ''}>
                {budgetUsedPercent === null ? '—' : `${budgetUsedPercent}%`}
              </strong>
            </div>
          </div>

          <div
            className="home-velocity-card"
            style={{
              '--budget-usage': waveUsagePercent / 100,
              '--budget-usage-percent': `${waveUsagePercent}%`
            }}
            aria-label={t('Spending pace and projection')}
          >
            <div className="home-velocity-row">
              <span className={`status-pill ${velocity.status}`}>{t(velocity.label)}</span>
            </div>
            <div className="home-velocity-metrics">
              <strong>{formatCurrency(velocity.dailyAverage)} <small>{t('/ day')}</small></strong>
              <span>{t(velocity.message)}</span>
            </div>
            {velocity.safeDailyLimit !== null && velocity.safeDailyLimit > 0 ? (
              <div className="home-velocity-safe-limit">
                {t('Safe Daily Limit')}: <strong>{formatCurrency(velocity.safeDailyLimit)}</strong> {t('/ day')}
              </div>
            ) : null}
          </div>

          <button
            type="button"
            className="primary-action full hero-add-button"
            onClick={onOpenAddExpense}
          >
            <Plus size={16} /> {t('Add Transaction')}
          </button>
        </div>
      </section>

      <Panel className="home-chart-card">
        <PanelHeader>
          <h2>{t('Weekly Analysis')}</h2>
        </PanelHeader>
        <WeeklyTrendChart
          weeklySpending={weeklySpending}
          dateFormat={preferences?.dateFormat}
          showSelectedDate={false}
          showReadoutMetrics={false}
          showMetricLabels={false}
          showLegendLabels
          balanceLegendLabel="Balance"
          balanceNotSetLabel="Balance not set"
        />
      </Panel>

      <Panel className="home-recent-card">
        <PanelHeader>
          <h2>{t('Recent transactions')}</h2>
          <button type="button" className="link-button" onClick={onOpenTransactions}>{t('View All')}</button>
        </PanelHeader>

        <div className="transaction-list compact">
          {transactionHistory.length === 0 ? (
            <EmptyState>{t('No transactions yet.')}</EmptyState>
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
