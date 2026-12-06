import { useEffect, useId, useState } from 'react';
import { formatCurrency, formatDate, formatWeeklyChartAxisLabel } from '../../lib/finance';

function formatCompactScale(value) {
  const numeric = Number(value || 0);
  const abs = Math.abs(numeric);
  const sign = numeric < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return `${sign}${Math.round(abs)}`;
}

export function WeeklyTrendChart({ weeklySpending = [], dateFormat }) {
  const uid = useId().replace(/:/g, '');
  const [selectedIndex, setSelectedIndex] = useState(Math.max(0, weeklySpending.length - 1));

  useEffect(() => {
    setSelectedIndex(Math.max(0, weeklySpending.length - 1));
  }, [weeklySpending.length]);

  if (!weeklySpending.length) {
    return (
      <div className="weekly-chart-empty">
        <p>Add expenses or a budget deposit to populate your 7-day financial curve.</p>
      </div>
    );
  }

  const chartWidth = 376;
  const chartHeight = 204;
  const plotTop = 14;
  const plotBottom = 152;
  const plotHeight = plotBottom - plotTop;
  const plotLeft = 42;
  const plotRight = 360;
  const plotWidth = plotRight - plotLeft;

  const getBalance = (day) => (day.remainingBalance !== undefined ? day.remainingBalance : day.remainingBudget ?? null);
  const hasBalance = weeklySpending.some((day) => getBalance(day) !== null);
  const values = weeklySpending.flatMap((day) => (
    hasBalance ? [day.expenses, getBalance(day)] : [day.expenses]
  ));
  const minValue = Math.min(0, ...values);
  const rawMax = Math.max(1, ...values);
  const valueRange = rawMax - minValue || 1;
  const midValue = minValue + valueRange / 2;

  const stepWidth = plotWidth / Math.max(1, weeklySpending.length - 1);
  const xForIndex = (index) => (
    weeklySpending.length === 1
      ? plotLeft + plotWidth / 2
      : plotLeft + (plotWidth * index) / (weeklySpending.length - 1)
  );
  const yForValue = (value) => plotBottom - ((value - minValue) / valueRange) * plotHeight;
  const zeroY = yForValue(0);

  const expensesCoords = weeklySpending.map((day, index) => ({
    x: xForIndex(index),
    y: yForValue(day.expenses)
  }));
  const expensesPoints = expensesCoords.map(({ x, y }) => `${x},${y}`).join(' ');
  const expensesAreaPoints = `${expensesCoords[0].x},${zeroY} ${expensesPoints} ${expensesCoords[expensesCoords.length - 1].x},${zeroY}`;

  const balancePoints = hasBalance
    ? weeklySpending.map((day, index) => `${xForIndex(index)},${yForValue(getBalance(day))}`).join(' ')
    : '';

  const safeIndex = Math.min(Math.max(0, selectedIndex), weeklySpending.length - 1);
  const activeDay = weeklySpending[safeIndex];
  const activeBalance = activeDay ? getBalance(activeDay) : null;
  const tickValues = [rawMax, midValue, minValue];

  return (
    <div className="weekly-chart-shell">
      <div className="weekly-chart-readout" data-testid="weekly-selected-readout">
        <div className="weekly-readout-date">
          <span>Selected day</span>
          <strong>{formatDate(activeDay.isoDate, dateFormat)}</strong>
        </div>
        <div className="weekly-readout-metrics">
          <div className="weekly-readout-pill is-expense">
            <small>Expenses</small>
            <strong>{formatCurrency(activeDay.expenses)}</strong>
          </div>
          {hasBalance ? (
            <div className="weekly-readout-pill is-balance">
              <small>Balance</small>
              <strong>{formatCurrency(activeBalance)}</strong>
            </div>
          ) : null}
        </div>
      </div>

      <svg
        className="weekly-trend-chart"
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        role="img"
        aria-label="Seven-day chart of daily expenses and available balance"
      >
        <defs>
          <linearGradient id={`expArea-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-primary)" stopOpacity="0.24" />
            <stop offset="100%" stopColor="var(--color-primary)" stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id={`expBar-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2b9d7d" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#17634f" stopOpacity="0.22" />
          </linearGradient>
        </defs>

        {tickValues.map((tick, index) => {
          const y = plotTop + (plotHeight * index) / 2;
          return (
            <g key={`grid-${index}`}>
              <line className="chart-gridline" x1={plotLeft} x2={plotRight} y1={y} y2={y} />
              <text className="weekly-axis-tick" x={plotLeft - 6} y={y + 3.5} textAnchor="end">
                {formatCompactScale(tick)}
              </text>
            </g>
          );
        })}

        <polygon className="weekly-expense-area" points={expensesAreaPoints} fill={`url(#expArea-${uid})`} />

        {weeklySpending.map((day, index) => {
          const x = xForIndex(index);
          const expenseY = yForValue(day.expenses);
          const isSelected = index === safeIndex;
          return (
            <g key={`bar-group-${day.isoDate}`}>
              {isSelected ? (
                <rect
                  className="weekly-day-highlight"
                  x={x - 16}
                  y={plotTop - 4}
                  width="32"
                  height={plotHeight + 8}
                  rx="8"
                />
              ) : null}
              <rect
                className={`weekly-expense-bar ${isSelected ? 'is-active' : ''}`}
                x={x - 9}
                y={Math.min(expenseY, zeroY)}
                width="18"
                height={Math.max(3, Math.abs(zeroY - expenseY))}
                rx="5"
                fill={`url(#expBar-${uid})`}
              >
                <title>{`${formatDate(day.isoDate, dateFormat)}: ${formatCurrency(day.expenses)} spent`}</title>
              </rect>
            </g>
          );
        })}

        <polyline className="weekly-expense-line" points={expensesPoints} />
        {hasBalance ? <polyline className="weekly-budget-line" points={balancePoints} /> : null}

        {weeklySpending.map((day, index) => {
          const x = xForIndex(index);
          const expenseY = yForValue(day.expenses);
          const dayBalance = getBalance(day);
          const balanceY = hasBalance ? yForValue(dayBalance) : null;
          const axisLabel = formatWeeklyChartAxisLabel(
            day.isoDate,
            index > 0 ? weeklySpending[index - 1].isoDate : null
          );
          const isSelected = index === safeIndex;
          const hitWidth = Math.max(28, stepWidth * 0.9);
          return (
            <g
              key={day.isoDate}
              className="weekly-day-hit"
              role="button"
              tabIndex={0}
              aria-label={`Inspect ${formatDate(day.isoDate, dateFormat)}`}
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
                r={isSelected ? 5 : 3.5}
              />
              {hasBalance ? (
                <circle
                  className={`weekly-budget-point ${isSelected ? 'is-selected' : ''}`}
                  cx={x}
                  cy={balanceY}
                  r={isSelected ? 5 : 3.5}
                />
              ) : null}
              <text
                className={`weekly-chart-date ${isSelected ? 'is-active' : ''}`}
                x={x}
                y="182"
                textAnchor="middle"
              >
                {axisLabel}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="weekly-chart-legend" aria-label="Chart legend">
        <span><i className="weekly-legend-dot expense-dot" />Expenses</span>
        <span><i className="weekly-legend-dot budget-dot" />{hasBalance ? 'Available Balance' : 'Balance not set'}</span>
        <span className="weekly-chart-hint">Tap any day to inspect</span>
      </div>
    </div>
  );
}
