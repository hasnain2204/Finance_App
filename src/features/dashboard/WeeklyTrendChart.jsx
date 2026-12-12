import { useEffect, useId, useState } from 'react';
import { formatCurrency, formatDate, formatWeeklyChartAxisLabel } from '../../lib/finance';
import { useI18n } from '../../i18n';

function formatCompactScale(value) {
  const numeric = Number(value || 0);
  const abs = Math.abs(numeric);
  const sign = numeric < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return `${sign}${Math.round(abs)}`;
}

function buildSmoothCurvePath(coords) {
  if (!coords.length) return '';
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;

  let path = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const midX = (p0.x + p1.x) / 2;
    path += ` C ${midX.toFixed(1)} ${p0.y.toFixed(1)}, ${midX.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return path;
}

export function WeeklyTrendChart({
  weeklySpending = [],
  dateFormat,
  showSelectedDate = true,
  showSelectedDateLabel = true,
  showReadoutMetrics = true,
  showMetricLabels = true,
  showLegendLabels = true,
  balanceLegendLabel = 'Available',
  balanceNotSetLabel = 'Available not set'
}) {
  const { t } = useI18n();
  const uid = useId().replace(/:/g, '');
  const [selectedIndex, setSelectedIndex] = useState(Math.max(0, weeklySpending.length - 1));

  useEffect(() => {
    setSelectedIndex(Math.max(0, weeklySpending.length - 1));
  }, [weeklySpending.length]);

  if (!weeklySpending.length) {
    return (
      <div className="weekly-chart-empty">
        <p>{t('Add expenses or a budget deposit to populate your 7-day financial curve.')}</p>
      </div>
    );
  }

  const chartWidth = 396;
  const chartHeight = 198;
  const plotTop = 14;
  const plotBottom = 150;
  const plotHeight = plotBottom - plotTop;
  const gridLeft = 48;
  const gridRight = 354;
  const dataLeft = 64;
  const dataRight = 340;
  const dataWidth = dataRight - dataLeft;

  const expenseValues = weeklySpending.map((day) => {
    const amount = Number(day.expenses ?? 0);
    return Number.isFinite(amount) ? Math.max(0, amount) : 0;
  });
  const getBalance = (day) => {
    const value = day.remainingBalance !== undefined ? day.remainingBalance : day.remainingBudget ?? null;
    if (value === null || value === undefined) return null;
    const amount = Number(value);
    return Number.isFinite(amount) ? amount : null;
  };
  const balanceValues = weeklySpending.map(getBalance);
  const hasBalance = balanceValues.some((value) => value !== null);
  const expenseMin = Math.min(0, ...expenseValues);
  const expenseMax = Math.max(1, ...expenseValues);
  const expenseRange = expenseMax - expenseMin || 1;
  const expenseMid = expenseMin + expenseRange / 2;
  const balanceMin = hasBalance ? Math.min(0, ...balanceValues.filter((value) => value !== null)) : 0;
  const balanceMax = hasBalance ? Math.max(1, ...balanceValues.filter((value) => value !== null)) : 1;
  const balanceRange = balanceMax - balanceMin || 1;

  const stepWidth = dataWidth / Math.max(1, weeklySpending.length - 1);
  const xForIndex = (index) => (
    weeklySpending.length === 1
      ? dataLeft + dataWidth / 2
      : dataLeft + (dataWidth * index) / (weeklySpending.length - 1)
  );
  const yForExpense = (value) => plotBottom - ((value - expenseMin) / expenseRange) * plotHeight;
  const yForBalance = (value) => plotBottom - ((value - balanceMin) / balanceRange) * plotHeight;
  const expenseZeroY = yForExpense(0);

  const expensesCoords = weeklySpending.map((day, index) => ({
    x: xForIndex(index),
    y: yForExpense(expenseValues[index])
  }));
  const expensesCurve = buildSmoothCurvePath(expensesCoords);
  const expensesAreaPath = `${expensesCurve} L ${expensesCoords[expensesCoords.length - 1].x.toFixed(1)} ${expenseZeroY.toFixed(1)} L ${expensesCoords[0].x.toFixed(1)} ${expenseZeroY.toFixed(1)} Z`;

  const balanceCoords = hasBalance
    ? weeklySpending.map((day, index) => ({
        x: xForIndex(index),
        y: yForBalance(balanceValues[index] ?? balanceMin)
      }))
    : [];
  const balanceCurve = buildSmoothCurvePath(balanceCoords);

  const safeIndex = Math.min(Math.max(0, selectedIndex), weeklySpending.length - 1);
  const activeDay = weeklySpending[safeIndex];
  const activeExpense = expenseValues[safeIndex];
  const activeBalance = balanceValues[safeIndex] ?? null;
  const tickValues = [expenseMax, expenseMid, expenseMin];
  const balanceTickValues = [balanceMax, balanceMin + balanceRange / 2, balanceMin];
  const axisLabelInterval = Math.max(1, Math.ceil(weeklySpending.length / 7));

  return (
    <div className="weekly-chart-shell">
      {showSelectedDate || showReadoutMetrics ? (
        <div className="weekly-chart-readout" data-testid="weekly-selected-readout">
          {showSelectedDate ? (
            <div className="weekly-readout-date">
              {showSelectedDateLabel ? <span>{t('Selected day')}</span> : null}
              <strong>{formatDate(activeDay.isoDate, dateFormat)}</strong>
            </div>
          ) : null}
          {showReadoutMetrics ? (
            <div className="weekly-readout-metrics">
              <div className="weekly-readout-pill is-expense">
                {showMetricLabels ? <small>{t('Expense')}</small> : null}
                <strong>{formatCurrency(activeExpense)}</strong>
              </div>
              {hasBalance ? (
                <div className="weekly-readout-pill is-balance">
                  {showMetricLabels ? <small>{t('Available')}</small> : null}
                  <strong>{activeBalance === null ? '—' : formatCurrency(activeBalance)}</strong>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <svg
        className="weekly-trend-chart"
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        role="img"
        aria-label={t('Daily expenses on the left axis and available balance on the right axis')}
      >
        <defs>
          <linearGradient id={`expArea-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#d97706" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#d97706" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id={`expBar-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.62" />
            <stop offset="100%" stopColor="#d97706" stopOpacity="0.18" />
          </linearGradient>
        </defs>

        {tickValues.map((tick, index) => {
          const y = plotTop + (plotHeight * index) / 2;
          return (
            <g key={`grid-${index}`}>
              <line className="chart-gridline" x1={gridLeft} x2={gridRight} y1={y} y2={y} />
              <text className="weekly-axis-tick expense-axis-tick" x={gridLeft - 8} y={y + 3.5} textAnchor="end">
                {formatCompactScale(tick)}
              </text>
              {hasBalance ? (
                <text className="weekly-axis-tick available-axis-tick" x={chartWidth - 4} y={y + 3.5} textAnchor="end">
                  {formatCompactScale(balanceTickValues[index])}
                </text>
              ) : null}
            </g>
          );
        })}

        <path className="weekly-expense-area" d={expensesAreaPath} fill={`url(#expArea-${uid})`} />

        {weeklySpending.map((day, index) => {
          const x = xForIndex(index);
          const expenseY = yForExpense(expenseValues[index]);
          const isSelected = index === safeIndex;
          return (
            <g key={`bar-group-${day.isoDate}`}>
              {isSelected ? (
                <rect
                  className="weekly-day-highlight"
                  x={x - 15}
                  y={plotTop - 4}
                  width="30"
                  height={plotHeight + 8}
                  rx="8"
                />
              ) : null}
              <rect
                className={`weekly-expense-bar ${isSelected ? 'is-active' : ''}`}
                x={x - 8}
                y={Math.min(expenseY, expenseZeroY)}
                width="16"
                height={Math.max(3, Math.abs(expenseZeroY - expenseY))}
                rx="5"
                fill={`url(#expBar-${uid})`}
              >
                <title>{t('{date}: {amount} spent', {
                  date: formatDate(day.isoDate, dateFormat),
                  amount: formatCurrency(expenseValues[index])
                })}</title>
              </rect>
            </g>
          );
        })}

        <path className="weekly-expense-line" d={expensesCurve} />
        {hasBalance ? <path className="weekly-budget-line" d={balanceCurve} /> : null}

        {weeklySpending.map((day, index) => {
          const x = xForIndex(index);
          const expenseY = yForExpense(expenseValues[index]);
          const dayBalance = balanceValues[index];
          const balanceY = hasBalance ? yForBalance(dayBalance ?? balanceMin) : null;
          const axisLabel = formatWeeklyChartAxisLabel(
            day.isoDate,
            index > 0 ? weeklySpending[index - 1].isoDate : null
          );
          const isSelected = index === safeIndex;
          const hitWidth = Math.max(1, Math.min(26, stepWidth * 0.9));
          const badgeHeight = 18;
          const badgeWidth = (label) => Math.max(30, label.length * 6 + 12);
          const expenseValueLabel = formatCompactScale(expenseValues[index]);
          const balanceValueLabel = hasBalance ? formatCompactScale(dayBalance) : null;
          let expenseBadgeY = Math.max(plotTop, Math.min(plotBottom - badgeHeight, expenseY - badgeHeight - 8));
          let balanceBadgeY = hasBalance
            ? Math.max(plotTop, Math.min(plotBottom - badgeHeight, balanceY - badgeHeight - 8))
            : null;

          if (hasBalance && Math.abs(expenseBadgeY - balanceBadgeY) < badgeHeight + 2) {
            if (expenseBadgeY <= plotTop + 2) {
              balanceBadgeY = Math.min(plotBottom - badgeHeight, expenseBadgeY + badgeHeight + 2);
            } else {
              expenseBadgeY = Math.max(plotTop, balanceBadgeY - badgeHeight - 2);
            }
          }

          return (
            <g
              key={day.isoDate}
              className="weekly-day-hit"
              role="button"
              tabIndex={0}
              aria-label={t('Inspect {date}', { date: formatDate(day.isoDate, dateFormat) })}
              onClick={() => setSelectedIndex(index)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  setSelectedIndex(index);
                }
              }}
            >
              <rect
                x={x - hitWidth / 2}
                y={plotTop - 6}
                width={hitWidth}
                height={chartHeight - plotTop}
                fill="transparent"
              />
              <circle
                className={`weekly-expense-point ${isSelected ? 'is-selected' : ''}`}
                cx={x}
                cy={expenseY}
                r={isSelected ? 4.8 : 3.4}
              />
              {hasBalance ? (
                <circle
                  className={`weekly-budget-point ${isSelected ? 'is-selected' : ''}`}
                  cx={x}
                  cy={balanceY}
                  r={isSelected ? 4.8 : 3.4}
                />
              ) : null}
              {isSelected ? (
                <>
                  <g className="weekly-chart-value-badge expense-value-badge" aria-hidden="true">
                    <rect
                      x={x - badgeWidth(expenseValueLabel) - 8}
                      y={expenseBadgeY}
                      width={badgeWidth(expenseValueLabel)}
                      height={badgeHeight}
                      rx="6"
                    />
                    <text
                      x={x - badgeWidth(expenseValueLabel) - 2}
                      y={expenseBadgeY + 12}
                    >
                      {expenseValueLabel}
                    </text>
                  </g>
                  {balanceValueLabel !== null ? (
                    <g className="weekly-chart-value-badge available-value-badge" aria-hidden="true">
                      <rect
                        x={x - badgeWidth(balanceValueLabel) - 8}
                        y={balanceBadgeY}
                        width={badgeWidth(balanceValueLabel)}
                        height={badgeHeight}
                        rx="6"
                      />
                      <text
                        x={x - badgeWidth(balanceValueLabel) - 2}
                        y={balanceBadgeY + 12}
                      >
                        {balanceValueLabel}
                      </text>
                    </g>
                  ) : null}
                </>
              ) : null}
              <text
                className={`weekly-chart-date ${isSelected ? 'is-active' : ''}`}
                x={x}
                y="178"
                textAnchor="middle"
              >
                {index % axisLabelInterval === 0 || index === weeklySpending.length - 1 ? axisLabel : ''}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="weekly-chart-legend" aria-label={t('Chart legend')}>
        <span aria-label={hasBalance ? t(balanceLegendLabel) : t(balanceNotSetLabel)}>
          <i className="weekly-legend-dot budget-dot" />
          {showLegendLabels ? (hasBalance ? t(balanceLegendLabel) : t(balanceNotSetLabel)) : null}
        </span>
        <span aria-label={t('Expense')}>
          <i className="weekly-legend-dot expense-dot" />
          {showLegendLabels ? t('Expense') : null}
        </span>
      </div>
    </div>
  );
}
