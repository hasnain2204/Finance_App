import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
  Zap
} from 'lucide-react';
import {
  buildWeeklyBalanceTrend,
  buildMonthlyExpenseTrend,
  calculateCategorySurge,
  calculateExpenseTotal,
  calculateFinancialHealthScore,
  calculateSpendingVelocity,
  calculateWeekdayWeekendSplit,
  filterTransactionsByRange,
  formatCurrency,
  formatDate,
  fromPaisa,
  getGlobalCurrency,
  getLocalDateString
} from '../../lib/finance';
import { CategoryIcon, EmptyState, Panel, PanelHeader, ThemedDatePicker } from '../../components/ui';
import { WeeklyTrendChart } from './WeeklyTrendChart';
import { translateSystemName, useI18n } from '../../i18n';

export function AnalyticsScreen({
  transactions = [],
  budgetHistory = [],
  budgets = [],
  totalBudgetPaisa = 0,
  monthlyBudget,
  monthlyExpense = 0,
  monthlyExpenseTrend = [],
  monthlyBudgetTrend = [],
  categoryTotals = [],
  paymentMethodTotals = [],
  categoryMap = {},
  paymentMap = {},
  dateFormat = 'DD MMM YYYY',
  currency,
  onOpenTransaction,
  budgetAnalysisRef
}) {
  const { t, locale } = useI18n();
  const [timeRange, setTimeRange] = useState('this-month');
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);

  const activeCurrency = (currency || getGlobalCurrency() || 'PKR').toUpperCase();
  const overallBudget = monthlyBudget !== undefined
    ? Number(monthlyBudget || 0)
    : fromPaisa(totalBudgetPaisa);
  const currentDate = useMemo(() => new Date(), []);
  const currentMonth = useMemo(() => getLocalDateString(currentDate).slice(0, 7), [currentDate]);
  const previousMonthDate = useMemo(() => new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1), [currentDate]);
  const previousMonth = useMemo(() => getLocalDateString(previousMonthDate).slice(0, 7), [previousMonthDate]);
  const [customDateRange, setCustomDateRange] = useState(() => {
    const today = getLocalDateString();
    return { start: `${today.slice(0, 7)}-01`, end: today };
  });
  const parseLocalDate = (value) => {
    const [year, month, day] = String(value).split('-').map(Number);
    return year && month && day ? new Date(year, month - 1, day) : new Date(currentDate);
  };
  const customStartDate = useMemo(
    () => parseLocalDate(customDateRange.start),
    [customDateRange.start, currentDate]
  );
  const customEndDate = useMemo(
    () => parseLocalDate(customDateRange.end),
    [customDateRange.end, currentDate]
  );

  const trendDays = useMemo(() => {
    const endDate = timeRange === 'custom'
      ? customEndDate
      : new Date(currentDate);
    let startDate = new Date(endDate);

    if (timeRange === 'custom') {
      startDate = customStartDate;
    } else if (timeRange === 'week') {
      startDate.setDate(startDate.getDate() - 6);
    } else if (timeRange === 'this-month' || timeRange === '6-months') {
      const monthsBack = timeRange === 'this-month' ? 1 : 6;
      const dayOfMonth = startDate.getDate();
      startDate.setDate(1);
      startDate.setMonth(startDate.getMonth() - monthsBack);
      startDate.setDate(Math.min(dayOfMonth, new Date(startDate.getFullYear(), startDate.getMonth() + 1, 0).getDate()));
    } else {
      const datedRecords = [
        ...transactions.map((transaction) => transaction.date),
        ...budgetHistory.map((entry) => entry.date)
      ].filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date || ''));
      if (datedRecords.length > 0) {
        startDate = new Date(`${datedRecords.sort()[0]}T12:00:00`);
      }
    }

    const startUtc = Date.UTC(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    const endUtc = Date.UTC(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
    const dayCount = Math.floor((endUtc - startUtc) / 86_400_000) + 1;
    return buildWeeklyBalanceTrend({
      transactions,
      budgetHistory,
      budgets,
      endDate,
      dayCount: Math.max(1, dayCount)
    });
  }, [timeRange, currentDate, customStartDate, customEndDate, transactions, budgetHistory, budgets]);

  // 1. Time Range Filtering
  const filteredTransactions = useMemo(() => {
    if (timeRange === 'custom') {
      return transactions
        .filter((transaction) => (
          transaction.date >= customDateRange.start && transaction.date <= customDateRange.end
        ))
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    }
    return filterTransactionsByRange(transactions, timeRange, currentDate);
  }, [transactions, timeRange, currentDate, customDateRange]);

  const totalSpentInRange = useMemo(() => {
    return filteredTransactions
      .filter((tx) => tx.type === 'expense')
      .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
  }, [filteredTransactions]);

  // Dynamic Category Totals for active time range
  const dynamicCategoryTotals = useMemo(() => {
    const totals = {};
    for (const tx of filteredTransactions) {
      if (tx.type !== 'expense') continue;
      const id = tx.categoryId || 'cat-other';
      totals[id] = (totals[id] || 0) + Number(tx.amount || 0);
    }
    return Object.entries(totals)
      .map(([id, amount]) => ({
        id,
        label: translateSystemName(id, categoryMap[id]?.name || 'Other'),
        amount
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [filteredTransactions, categoryMap]);

  // Dynamic Payment Method Totals for active time range
  const dynamicPaymentTotals = useMemo(() => {
    const totals = {};
    for (const tx of filteredTransactions) {
      if (tx.type !== 'expense') continue;
      const id = tx.paymentMethodId || 'pm-other';
      totals[id] = (totals[id] || 0) + Number(tx.amount || 0);
    }
    return Object.entries(totals)
      .map(([id, amount]) => ({
        id,
        label: translateSystemName(id, paymentMap[id]?.name || 'Other'),
        amount
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [filteredTransactions, paymentMap]);

  // 2. Spending Velocity & Month-End Run-Rate (Current Month)
  const velocity = useMemo(() => {
    return calculateSpendingVelocity({
      transactions,
      monthlyExpense,
      overallBudget,
      referenceDate: currentDate
    });
  }, [transactions, monthlyExpense, overallBudget, currentDate]);

  // 3. Financial Health Score (0-100)
  const healthScore = useMemo(() => {
    return calculateFinancialHealthScore({
      totalSpent: monthlyExpense,
      overallBudget,
      daysElapsed: velocity.daysElapsed,
      daysInMonth: velocity.daysInMonth
    });
  }, [monthlyExpense, overallBudget, velocity]);

  // Dynamic Trend & Multi-Period Calculations
  const customRangeMonthsCount = Math.max(
    1,
    (customEndDate.getFullYear() - customStartDate.getFullYear()) * 12 +
      customEndDate.getMonth() - customStartDate.getMonth() + 1
  );
  const trendMonthsCount = timeRange === 'all-time'
    ? 12
    : timeRange === 'custom'
      ? Math.min(12, customRangeMonthsCount)
      : 6;
  const trendEndDate = timeRange === 'custom' ? customEndDate : currentDate;
  const dynamicMonthlyTrend = useMemo(() => {
    return buildMonthlyExpenseTrend(
      timeRange === 'custom' ? filteredTransactions : transactions,
      trendMonthsCount,
      trendEndDate
    );
  }, [timeRange, transactions, filteredTransactions, trendMonthsCount, trendEndDate]);

  const spendingHistoryTotal = dynamicMonthlyTrend.reduce((total, month) => total + month.amount, 0);
  const activeHighestTrend = Math.max(1, ...dynamicMonthlyTrend.map((m) => m.amount));

  const periodMonthsCount = useMemo(() => {
    if (timeRange === 'week' || timeRange === 'this-month' || timeRange === 'last-month') return 1;
    if (timeRange === '6-months') return 6;
    if (timeRange === 'custom') return customRangeMonthsCount;
    const monthsSet = new Set(filteredTransactions.map((tx) => (tx.date || '').slice(0, 7)));
    return Math.max(1, monthsSet.size);
  }, [timeRange, filteredTransactions, customRangeMonthsCount]);

  const monthlyAverageSpent = totalSpentInRange / periodMonthsCount;
  const weeklyBudget = overallBudget > 0 ? overallBudget / 4.3 : 0;
  const periodBudget = timeRange === 'week' ? weeklyBudget : overallBudget * periodMonthsCount;
  const isWithinWeeklyBudget = overallBudget > 0 && totalSpentInRange <= weeklyBudget;

  const lastMonthDays = useMemo(() => {
    return new Date(currentDate.getFullYear(), currentDate.getMonth(), 0).getDate();
  }, [currentDate]);

  const lastMonthHealthScore = useMemo(() => {
    return calculateFinancialHealthScore({
      totalSpent: totalSpentInRange,
      overallBudget,
      daysElapsed: lastMonthDays,
      daysInMonth: lastMonthDays
    });
  }, [totalSpentInRange, overallBudget, lastMonthDays]);

  const multiMonthHealthScore = useMemo(() => {
    return calculateFinancialHealthScore({
      totalSpent: monthlyAverageSpent,
      overallBudget,
      daysElapsed: 30,
      daysInMonth: 30
    });
  }, [monthlyAverageSpent, overallBudget]);

  const weeklyHealthScore = useMemo(() => {
    return calculateFinancialHealthScore({
      totalSpent: totalSpentInRange,
      overallBudget: weeklyBudget,
      daysElapsed: 7,
      daysInMonth: 7
    });
  }, [totalSpentInRange, weeklyBudget]);

  const activeHealthScore = useMemo(() => {
    if (timeRange === 'week') return weeklyHealthScore;
    if (timeRange === 'this-month') return healthScore;
    if (timeRange === 'last-month') return lastMonthHealthScore;
    return multiMonthHealthScore;
  }, [timeRange, healthScore, lastMonthHealthScore, multiMonthHealthScore, weeklyHealthScore]);

  // 4. Weekday vs Weekend Spending Split
  const weekdayWeekend = useMemo(() => {
    return calculateWeekdayWeekendSplit(filteredTransactions);
  }, [filteredTransactions]);

  // 5. Category Surge / Drift Detector
  const categorySurge = useMemo(() => {
    return calculateCategorySurge(transactions, currentMonth, previousMonth, categoryMap);
  }, [transactions, currentMonth, previousMonth, categoryMap]);

  // Selected Category Transactions for Drill-Down
  const selectedCategoryTransactions = useMemo(() => {
    if (!selectedCategoryId) return [];
    return filteredTransactions.filter((tx) => tx.categoryId === selectedCategoryId);
  }, [filteredTransactions, selectedCategoryId]);

  const selectedCategoryData = useMemo(() => {
    if (!selectedCategoryId) return null;
    const cat = dynamicCategoryTotals.find((c) => c.id === selectedCategoryId);
    return cat || { id: selectedCategoryId, label: translateSystemName(selectedCategoryId, categoryMap[selectedCategoryId]?.name || 'Category'), amount: 0 };
  }, [dynamicCategoryTotals, selectedCategoryId, categoryMap]);

  // Donut Gradient Configuration
  const categoryColors = ['#17634f', '#d02222', '#30a316', '#f59e0b', '#8b5cf6', '#06b6d4', '#ec4899', '#63726a'];
  let categoryGradientStart = 0;
  const categoryGradient = dynamicCategoryTotals.length
    ? dynamicCategoryTotals.map((item, index) => {
        const start = categoryGradientStart;
        categoryGradientStart += totalSpentInRange ? (item.amount / totalSpentInRange) * 100 : 0;
        return `${categoryColors[index % categoryColors.length]} ${start}% ${categoryGradientStart}%`;
      }).join(', ')
    : '#e8efeb 0% 100%';

  const timeRangeOptions = [
    { key: 'week', label: 'W', name: t('1 week'), ariaLabel: '1 week' },
    { key: 'this-month', label: 'M', name: t('1 month'), ariaLabel: '1 month' },
    { key: '6-months', label: '6M', name: t('6 months'), ariaLabel: '6 months' },
    { key: 'all-time', label: t('All'), name: t('All'), ariaLabel: t('All') },
    { key: 'custom', label: t('Custom'), name: t('Custom date range'), ariaLabel: t('Custom') }
  ];

  const chartWidth = 360;
  const chartHeight = 190;
  const left = 22;
  const right = 338;
  const top = 16;
  const bottom = 148;
  const plotHeight = bottom - top;
  const hasMonthlyBudget = monthlyBudgetTrend.some((month) => month.budget !== null);
  const maxValue = Math.max(
    1,
    ...monthlyBudgetTrend.map((month) => Math.max(month.amount, month.budget || 0))
  );
  const xForIndex = (index) => left + ((right - left) * index) / Math.max(1, monthlyBudgetTrend.length - 1);
  const yForValue = (value) => bottom - (value / maxValue) * plotHeight;
  const budgetPoints = monthlyBudgetTrend
    .filter((month) => month.budget !== null)
    .map((month) => {
      const index = monthlyBudgetTrend.indexOf(month);
      return `${xForIndex(index)},${yForValue(month.budget)}`;
    });
  const budgetLinePath = budgetPoints.length
    ? budgetPoints.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point}`).join(' ')
    : '';

  const monthLabel = (date) => date.toLocaleDateString(locale, { month: 'short' });
  const highestTrendAmount = Math.max(1, ...monthlyExpenseTrend.map((m) => m.amount));

  return (
    <div className="stacked-blocks analytics-v2">
      <section className="analytics-range-selector" role="radiogroup" aria-label={t('Select analytics period')}>
        {timeRangeOptions.map((option) => (
          <button
            key={option.key}
            type="button"
            role="radio"
            aria-checked={timeRange === option.key}
            aria-label={option.ariaLabel}
            className={`range-pill ${timeRange === option.key ? 'active' : ''}`}
            onClick={() => {
              setTimeRange(option.key);
              setSelectedCategoryId(null);
            }}
          >
            {option.label}
          </button>
        ))}
      </section>
      {timeRange === 'custom' ? (
        <div className="analytics-custom-date-range" role="group" aria-label={t('Custom date range')}>
          <div className="analytics-custom-date-field">
            <label htmlFor="analytics-custom-start">{t('Start date')}</label>
            <ThemedDatePicker
              id="analytics-custom-start"
              name="customStartDate"
              label="Start date"
              value={customDateRange.start}
              dateFormat={dateFormat}
              onChange={(event) => {
                const start = event.target.value;
                setCustomDateRange((range) => ({
                  start,
                  end: start > range.end ? start : range.end
                }));
                setSelectedCategoryId(null);
              }}
            />
          </div>
          <div className="analytics-custom-date-field">
            <label htmlFor="analytics-custom-end">{t('End date')}</label>
            <ThemedDatePicker
              id="analytics-custom-end"
              name="customEndDate"
              label="End date"
              value={customDateRange.end}
              dateFormat={dateFormat}
              onChange={(event) => {
                const end = event.target.value;
                setCustomDateRange((range) => ({
                  start: end < range.start ? end : range.start,
                  end
                }));
                setSelectedCategoryId(null);
              }}
            />
          </div>
        </div>
      ) : null}

      {/* Executive Health & Financial Velocity */}
      <Panel className="analytics-overview">
        <PanelHeader>
          <h2>{t('Financial Velocity')}</h2>
          <div className="analytics-health-badge" title={t('Budget Adherence Rating')}>
            <span className="health-score">{activeHealthScore.score !== null ? activeHealthScore.score : '—'}</span>
            <span className="health-label">{t(activeHealthScore.rating)}</span>
          </div>
        </PanelHeader>

        {timeRange === 'week' ? (
          <>
            <div className="velocity-summary-grid">
              <div className="velocity-metric-item">
                <div className="velocity-row-copy">
                  <span className="velocity-label"><Calendar size={14} className="velocity-icon" /> {t('Period Total')}</span>
                  <small className="velocity-sub">{t('Last 7 days')}</small>
                </div>
                <strong className="velocity-value">{formatCurrency(totalSpentInRange)}</strong>
              </div>
              <div className="velocity-metric-item">
                <div className="velocity-row-copy">
                  <span className="velocity-label"><Zap size={14} className="velocity-icon" /> {t('Daily Average')}</span>
                  <small className="velocity-sub">{t('Across 7 days')}</small>
                </div>
                <strong className="velocity-value">{formatCurrency(totalSpentInRange / 7)}</strong>
              </div>
              <div className="velocity-metric-item">
                <div className="velocity-row-copy">
                  <span className="velocity-label"><CheckCircle2 size={14} className="velocity-icon" /> {t('Budget Status')}</span>
                  <small className="velocity-sub">
                    {overallBudget > 0 ? t('Weekly target {amount}', { amount: formatCurrency(weeklyBudget) }) : t('Set a monthly budget for tracking')}
                  </small>
                </div>
                <strong className="velocity-value">
                  {overallBudget > 0 ? (isWithinWeeklyBudget ? t('Within Budget') : t('HIGH')) : t('No Budget')}
                </strong>
              </div>
            </div>
            {overallBudget > 0 ? (
              <div className="velocity-timeline-bar" aria-label={t('Weekly budget utilization')}>
                <div className="timeline-labels">
                  <span>{t('Last 7 days')}</span>
                  <span className={`status-pill ${isWithinWeeklyBudget ? 'good' : 'danger'}`}>
                    {t(isWithinWeeklyBudget ? 'On Track' : 'HIGH')}
                  </span>
                </div>
                <div className="timeline-track">
                  <div
                    className={`timeline-fill ${isWithinWeeklyBudget ? 'good' : 'danger'}`}
                    style={{ width: `${Math.min(100, Math.round((totalSpentInRange / weeklyBudget) * 100))}%` }}
                  />
                </div>
              </div>
            ) : null}
          </>
        ) : timeRange === 'this-month' ? (
          <>
            <div className="velocity-summary-grid">
              <div className="velocity-metric-item">
                <div className="velocity-row-copy">
                  <span className="velocity-label">
                    <Zap size={14} className="velocity-icon" /> {t('Daily Run-Rate')}
                  </span>
                  <small className="velocity-sub">{t('Pace per day ({count} days in)', { count: velocity.daysElapsed })}</small>
                </div>
                <strong className="velocity-value">{formatCurrency(velocity.dailyAverage)}</strong>
              </div>

              <div className="velocity-metric-item">
                <div className="velocity-row-copy">
                  <span className="velocity-label">
                    <Clock size={14} className="velocity-icon" /> {t('Est. Month-End')}
                  </span>
                  <small className="velocity-sub">{t(velocity.message)}</small>
                </div>
                <strong className={`velocity-value ${velocity.status === 'danger' ? 'danger' : ''}`}>
                  {formatCurrency(velocity.projectedTotal)}
                </strong>
              </div>

              {velocity.safeDailyLimit !== null && velocity.safeDailyLimit > 0 ? (
                <div className="velocity-metric-item">
                  <div className="velocity-row-copy">
                    <span className="velocity-label">
                      <CheckCircle2 size={14} className="velocity-icon" /> {t('Safe Daily Limit')}
                    </span>
                    <small className="velocity-sub">{t('Remaining daily allowance')}</small>
                  </div>
                  <strong className="velocity-value">{formatCurrency(velocity.safeDailyLimit)}</strong>
                </div>
              ) : null}
            </div>

            {overallBudget > 0 ? (
              <div className="velocity-timeline-bar" aria-label={t('Month progress and budget burn')}>
                <div className="timeline-labels">
                  <span>{t('Day {current} of {total}', { current: velocity.daysElapsed, total: velocity.daysInMonth })}</span>
                  <span className={`status-pill ${velocity.status}`}>{t(velocity.label)}</span>
                </div>
                <div className="timeline-track">
                  <div
                    className={`timeline-fill ${velocity.status}`}
                    style={{ width: `${Math.min(100, Math.round((velocity.dailyAverage * velocity.daysElapsed / overallBudget) * 100))}%` }}
                  />
                </div>
              </div>
            ) : null}
          </>
        ) : timeRange === 'last-month' ? (
          <>
            <div className="velocity-summary-grid">
              <div className="velocity-metric-item">
                <div className="velocity-row-copy">
                  <span className="velocity-label">
                    <Calendar size={14} className="velocity-icon" /> {t('Total Spent')}
                  </span>
                  <small className="velocity-sub">{t('Last calendar month')}</small>
                </div>
                <strong className="velocity-value">{formatCurrency(totalSpentInRange)}</strong>
              </div>

              <div className="velocity-metric-item">
                <div className="velocity-row-copy">
                  <span className="velocity-label">
                    <Zap size={14} className="velocity-icon" /> {t('Daily Average')}
                  </span>
                  <small className="velocity-sub">{t('Across {count} days', { count: lastMonthDays })}</small>
                </div>
                <strong className="velocity-value">
                  {formatCurrency(lastMonthDays > 0 ? totalSpentInRange / lastMonthDays : 0)}
                </strong>
              </div>

              <div className="velocity-metric-item">
                <div className="velocity-row-copy">
                  <span className="velocity-label">
                    <CheckCircle2 size={14} className="velocity-icon" /> {t('Budget Status')}
                  </span>
                  <small className="velocity-sub">
                    {overallBudget > 0
                      ? totalSpentInRange <= overallBudget
                        ? t('Saved {amount}', { amount: formatCurrency(overallBudget - totalSpentInRange) })
                        : t('Over by {amount}', { amount: formatCurrency(totalSpentInRange - overallBudget) })
                      : t('Set a budget for tracking')}
                  </small>
                </div>
                <strong className="velocity-value">
                  {overallBudget > 0
                    ? totalSpentInRange <= overallBudget
                      ? t('Within Budget')
                      : t('Exceeded')
                    : t('No Budget')}
                </strong>
              </div>
            </div>

            {overallBudget > 0 ? (
              <div className="velocity-timeline-bar" aria-label={t('Last month final budget burn')}>
                <div className="timeline-labels">
                  <span>{t('Full Month ({count} Days)', { count: lastMonthDays })}</span>
                  <span className={`status-pill ${totalSpentInRange <= overallBudget ? 'good' : 'danger'}`}>
                    {t(totalSpentInRange <= overallBudget ? 'Under Budget' : 'Over Budget')}
                  </span>
                </div>
                <div className="timeline-track">
                  <div
                    className={`timeline-fill ${totalSpentInRange <= overallBudget ? 'good' : 'danger'}`}
                    style={{ width: `${Math.min(100, Math.round((totalSpentInRange / overallBudget) * 100))}%` }}
                  />
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <>
            <div className="velocity-summary-grid">
              <div className="velocity-metric-item">
                <div className="velocity-row-copy">
                  <span className="velocity-label">
                    <Calendar size={14} className="velocity-icon" /> {t('Period Total')}
                  </span>
                  <small className="velocity-sub">{t('{count} transactions recorded', { count: filteredTransactions.length })}</small>
                </div>
                <strong className="velocity-value">{formatCurrency(totalSpentInRange)}</strong>
              </div>

              <div className="velocity-metric-item">
                <div className="velocity-row-copy">
                  <span className="velocity-label">
                    <Activity size={14} className="velocity-icon" /> {t('Monthly Average')}
                  </span>
                  <small className="velocity-sub">{t('Average across {count} months', { count: periodMonthsCount })}</small>
                </div>
                <strong className="velocity-value">{formatCurrency(monthlyAverageSpent)}</strong>
              </div>

              <div className="velocity-metric-item">
                <div className="velocity-row-copy">
                  <span className="velocity-label">
                    <Zap size={14} className="velocity-icon" /> {t('Daily Average')}
                  </span>
                  <small className="velocity-sub">{t('Per day in this range')}</small>
                </div>
                <strong className="velocity-value">
                  {formatCurrency(totalSpentInRange / Math.max(1, periodMonthsCount * 30))}
                </strong>
              </div>
            </div>

            {overallBudget > 0 ? (
              <div className="velocity-timeline-bar" aria-label={t('Period average budget utilization')}>
                <div className="timeline-labels">
                  <span>{t('Period Avg vs Monthly Budget')}</span>
                  <span className={`status-pill ${monthlyAverageSpent <= overallBudget ? 'good' : 'danger'}`}>
                    {t(monthlyAverageSpent <= overallBudget ? 'Sustainable Pace' : 'HIGH')}
                  </span>
                </div>
                <div className="timeline-track">
                  <div
                    className={`timeline-fill ${monthlyAverageSpent <= overallBudget ? 'good' : 'danger'}`}
                    style={{ width: `${Math.min(100, Math.round((monthlyAverageSpent / overallBudget) * 100))}%` }}
                  />
                </div>
              </div>
            ) : null}
          </>
        )}
      </Panel>

      <Panel className="analytics-trend-panel">
        <PanelHeader>
          <h2>{t('Spending Trends')}</h2>
        </PanelHeader>
        <WeeklyTrendChart
          weeklySpending={trendDays}
          dateFormat={dateFormat}
          showSelectedDateLabel={false}
          showReadoutMetrics={false}
          showMetricLabels={false}
          showLegendLabels
        />
      </Panel>

      {/* Category Surge Alert (Anomaly Detection) */}
      {categorySurge ? (
        <article className="surge-alert-card" aria-label={t('Category surge alert')}>
          <div className="surge-icon-wrap">
            <Sparkles size={18} />
          </div>
          <div className="surge-copy">
            <strong>{categorySurge.isNew ? t('New Spending in {category}', { category: categorySurge.categoryName }) : t('Spending Surge in {category}', { category: categorySurge.categoryName })}</strong>
            <p>
              {categorySurge.isNew
                ? t('First-time activity with {amount} logged this month.', { amount: formatCurrency(categorySurge.currentAmount) })
                : t('Increased by {percent}% (+{amount}) compared to last month.', { percent: Math.round(categorySurge.percentChange), amount: formatCurrency(categorySurge.diffAmount) })}
            </p>
          </div>
        </article>
      ) : null}

      {/* 4. Category Breakdown & Interactive Drill-Down */}
      <Panel className="analytics-section">
        <PanelHeader>
          <h2>{t('Spending by Category')}</h2>
          <span className="range-indicator">{timeRangeOptions.find((o) => o.key === timeRange)?.name}</span>
        </PanelHeader>

        <div className="analytics-donut-layout">
          {dynamicCategoryTotals.length === 0 ? (
            <EmptyState>{t('No expense data recorded in this time range.')}</EmptyState>
          ) : (
            <>
              <div
                className="analytics-donut"
                role="img"
                aria-label={t('Category spending breakdown totaling {amount}', { amount: formatCurrency(totalSpentInRange) })}
                style={{ background: `conic-gradient(${categoryGradient})` }}
              >
                <span>
                  <small>{t('Total spent')}</small>
                  <strong>{formatCurrency(totalSpentInRange)}</strong>
                </span>
              </div>
              <div className="analytics-donut-legend">
                {dynamicCategoryTotals.map((item, index) => {
                  const share = totalSpentInRange > 0 ? (item.amount / totalSpentInRange) * 100 : 0;
                  const isSelected = selectedCategoryId === item.id;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      className={`analytics-donut-item clickable ${isSelected ? 'active' : ''}`}
                      onClick={() => setSelectedCategoryId(isSelected ? null : item.id)}
                      title={t('Click to inspect {category}', { category: item.label })}
                    >
                      <i style={{ background: categoryColors[index % categoryColors.length] }} />
                      <span>{item.label}</span>
                      <strong>{share.toFixed(1)}%</strong>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Category Drill-Down Inspection View */}
        {selectedCategoryData ? (
          <section className="category-drilldown-panel" aria-label={t('Filtered ledger for {category}', { category: selectedCategoryData.label })}>
            <div className="drilldown-header">
              <h3>{selectedCategoryData.label}</h3>
              <button
                type="button"
                className="drilldown-close"
                onClick={() => setSelectedCategoryId(null)}
                aria-label={t('Clear filter')}
              >
                <X size={16} /> {t('Clear filter')}
              </button>
            </div>
            <div className="drilldown-metrics">
              <div>
                <span>{t('Total Spent')}</span>
                <strong>{formatCurrency(selectedCategoryData.amount)}</strong>
              </div>
              <div>
                <span>{t('Transactions')}</span>
                <strong>{selectedCategoryTransactions.length}</strong>
              </div>
              <div>
                <span>{t('Share of Total')}</span>
                <strong>
                  {totalSpentInRange > 0 ? ((selectedCategoryData.amount / totalSpentInRange) * 100).toFixed(1) : 0}%
                </strong>
              </div>
            </div>

            <div className="drilldown-transactions-list">
              {selectedCategoryTransactions.slice(0, 5).map((tx) => (
                <button
                  type="button"
                  key={tx.id}
                  className="drilldown-tx-row"
                  onClick={() => onOpenTransaction && onOpenTransaction(tx)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div className="transaction-icon expense" style={{ width: 34, height: 34, flexShrink: 0 }}>
                      <CategoryIcon nameOrId={categoryMap[selectedCategoryData.id]?.name || selectedCategoryData.id} size={15} />
                    </div>
                    <div className="tx-copy">
                      <strong>{tx.title || t('Expense')}</strong>
                      <small>{formatDate(tx.date, dateFormat)} · {translateSystemName(tx.paymentMethodId, paymentMap[tx.paymentMethodId]?.name || 'Cash')}</small>
                    </div>
                  </div>
                  <strong className="tx-amount">{formatCurrency(tx.amount)}</strong>
                </button>
              ))}
            </div>
            {selectedCategoryTransactions.length > 5 ? (
              <p className="drilldown-more-notice">
                {t('Showing recent 5 of {count} transactions in this period.', { count: selectedCategoryTransactions.length })}
              </p>
            ) : null}
          </section>
        ) : null}
      </Panel>

      {/* 5. Weekday vs Weekend Spending Habits */}
      <Panel className="analytics-section">
        <PanelHeader>
          <h2>{t('Weekday vs. Weekend Habits')}</h2>
        </PanelHeader>

        <div className="habit-split-container">
          {weekdayWeekend.peakDay ? (
            <div className="habit-peak-badge">
              <Sparkles size={13} className="peak-icon" />
              <span>
                {t('Peak spending day:')} <strong>{weekdayWeekend.peakDay.name}</strong> ({formatCurrency(weekdayWeekend.peakDay.amount)})
              </span>
            </div>
          ) : null}

          <div className="habit-split-bar" aria-label={t('Weekday to Weekend ratio')}>
            <div
              className="habit-weekday-fill"
              style={{ width: `${Math.round(weekdayWeekend.weekdayPercent)}%` }}
              title={t('Weekdays: {percent}%', { percent: Math.round(weekdayWeekend.weekdayPercent) })}
            />
            <div
              className="habit-weekend-fill"
              style={{ width: `${Math.round(weekdayWeekend.weekendPercent)}%` }}
              title={t('Weekends: {percent}%', { percent: Math.round(weekdayWeekend.weekendPercent) })}
            />
          </div>

          <div className="habit-metrics-grid">
            <div className="habit-metric-box weekday">
              <div className="habit-row-left">
                <span className="dot weekday-dot" />
                <div>
                  <span>{t('Weekdays (Mon–Fri)')}</span>
                  <small>{t('{count} transactions ({percent}%)', { count: weekdayWeekend.weekdayCount, percent: Math.round(weekdayWeekend.weekdayPercent) })}</small>
                </div>
              </div>
              <strong>{formatCurrency(weekdayWeekend.weekdayTotal)}</strong>
            </div>
            <div className="habit-metric-box weekend">
              <div className="habit-row-left">
                <span className="dot weekend-dot" />
                <div>
                  <span>{t('Weekends (Sat–Sun)')}</span>
                  <small>{t('{count} transactions ({percent}%)', { count: weekdayWeekend.weekendCount, percent: Math.round(weekdayWeekend.weekendPercent) })}</small>
                </div>
              </div>
              <strong>{formatCurrency(weekdayWeekend.weekendTotal)}</strong>
            </div>
          </div>
        </div>
      </Panel>

      {/* 6. Spending by Payment Method */}
      <Panel className="analytics-section">
        <PanelHeader>
          <h2>{t('Spending by Method')}</h2>
        </PanelHeader>
        <div className="category-list">
          {dynamicPaymentTotals.length === 0 ? (
            <EmptyState>{t('No payment data recorded yet.')}</EmptyState>
          ) : (
            dynamicPaymentTotals.map(({ label, amount }) => (
              <div key={label} className="category-row">
                <span>{label}</span>
                <strong>{formatCurrency(amount)}</strong>
              </div>
            ))
          )}
        </div>
      </Panel>

      {/* 7. Budget Performance & Monthly Trend */}
      <Panel ref={budgetAnalysisRef} className="budget-analytics-panel">
        <PanelHeader>
          <h2>
            {timeRange === 'week'
              ? t('Weekly Budget')
              : timeRange === 'this-month'
              ? t('This Month’s Budget')
              : timeRange === 'last-month'
                ? t('Last Month’s Budget')
                : timeRange === 'all-time'
                  ? t('Overall Budget')
                  : timeRange === 'custom'
                    ? t('Custom Period Budget')
                    : t('6-Month Budget')}
          </h2>
          <span className="range-indicator">
            {timeRange === 'custom'
              ? `${formatDate(customDateRange.start, dateFormat)} – ${formatDate(customDateRange.end, dateFormat)}`
              : timeRangeOptions.find((o) => o.key === timeRange)?.name}
          </span>
        </PanelHeader>
        {overallBudget > 0 ? (
          <section className="budget-overall-summary">
            <div className="budget-summary">
              <div className="budget-summary-item">
                <span>{t(timeRange === 'week' ? 'Weekly budget' : timeRange === 'this-month' || timeRange === 'last-month' ? 'Total budget' : 'Cumulative budget')}</span>
                <strong>{formatCurrency(periodBudget)}</strong>
              </div>
              <div className="budget-summary-item">
                <span>{t('Total expenses')}</span>
                <strong>{formatCurrency(totalSpentInRange)}</strong>
              </div>
              <div className="budget-summary-item">
                <span>
                  {periodBudget - totalSpentInRange < 0
                    ? t('Spent over budget')
                    : t('Remaining budget')}
                </span>
                <strong
                  className={
                    periodBudget - totalSpentInRange < 0
                      ? 'expense'
                      : 'budget-change-value'
                  }
                >
                  {formatCurrency(Math.abs(periodBudget - totalSpentInRange))}
                </strong>
              </div>
            </div>
            <div
              className={`budget-progress${periodBudget - totalSpentInRange < 0 ? ' over-budget' : ''}`}
              role="progressbar"
              aria-label={t('Overall budget spent')}
              aria-valuemin="0"
              aria-valuemax={periodBudget}
              aria-valuenow={Math.min(totalSpentInRange, periodBudget)}
              aria-valuetext={t('{percent}% used', { percent: Math.round((totalSpentInRange / periodBudget) * 100) })}
            >
              <span
                style={{
                  width: `${Math.min((totalSpentInRange / periodBudget) * 100, 100)}%`
                }}
              />
            </div>
            <p className="analytics-footnote">
              {timeRange === 'week'
                ? t('{percent}% of your weekly budget has been used.', { percent: Math.round((totalSpentInRange / periodBudget) * 100) })
                : timeRange === 'this-month'
                ? t('{percent}% of your monthly budget has been used.', { percent: Math.round((totalSpentInRange / overallBudget) * 100) })
                : timeRange === 'last-month'
                  ? t('{percent}% of last month’s budget was used.', { percent: Math.round((totalSpentInRange / overallBudget) * 100) })
                  : t('{percent}% of the cumulative budget for this period used.', { percent: Math.round((totalSpentInRange / (overallBudget * periodMonthsCount)) * 100) })}
            </p>
          </section>
        ) : (
          <EmptyState>{t('Add a budget in the Budget tab to see performance tracking here.')}</EmptyState>
        )}
      </Panel>

      <Panel className="analytics-section spending-history-panel">
        <PanelHeader>
          <h2>{t('Spending history')}</h2>
          <span className="range-indicator">{t(timeRange === 'all-time' ? 'Overall' : 'Recent months')}</span>
        </PanelHeader>
        <div className="spending-history-summary">
          <span>{t('Last {count} months', { count: trendMonthsCount })}</span>
          <strong>{formatCurrency(spendingHistoryTotal)}</strong>
        </div>
        <div
          className="monthly-trend-chart"
          style={{ '--month-cols': dynamicMonthlyTrend.length }}
          role="img"
          aria-label={t('Expense totals for {count} months', { count: trendMonthsCount })}
        >
          {dynamicMonthlyTrend.map((month) => {
            const barHeight = month.amount > 0 ? Math.max(8, (month.amount / activeHighestTrend) * 100) : 0;
            const isCurrentMonth = month.month === currentMonth;
            const compactLabel = month.amount >= 1_000_000
              ? `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(month.amount / 1_000_000)}M`
              : month.amount >= 1000
              ? `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(month.amount / 1000)}k`
                : month.amount > 0
                ? new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.round(month.amount))
                  : '—';
            return (
              <div className={`monthly-trend-column ${isCurrentMonth ? 'is-current' : ''}`} key={month.month}>
                <strong title={`${month.month}: ${formatCurrency(month.amount)}`}>
                  {compactLabel}
                </strong>
                <div className="monthly-trend-track">
                  <span style={{ height: `${barHeight}%` }} />
                </div>
                <small>{monthLabel(month.date)}</small>
              </div>
            );
          })}
        </div>
        <p className="analytics-footnote">{t('Expense totals by month')} · {activeCurrency}</p>
      </Panel>
    </div>
  );
}
