import { formatCurrency, formatDate, formatWeeklyChartAxisLabel } from '../../lib/finance';

export function WeeklyTrendChart({ weeklySpending, dateFormat }) {
  const chartWidth = 360;
  const plotTop = 14;
  const plotBottom = 142;
  const plotHeight = plotBottom - plotTop;
  const plotLeft = 14;
  const plotWidth = chartWidth - plotLeft * 2;
  const getBalance = (day) => (day.remainingBalance !== undefined ? day.remainingBalance : day.remainingBudget ?? null);
  const hasBalance = weeklySpending.some((day) => getBalance(day) !== null);
  const values = weeklySpending.flatMap((day) => (
    hasBalance ? [day.expenses, getBalance(day)] : [day.expenses]
  ));
  const minValue = Math.min(0, ...values);
  const maxValue = Math.max(1, ...values);
  const valueRange = maxValue - minValue || 1;
  const xForIndex = (index) => plotLeft + (plotWidth * index) / Math.max(1, weeklySpending.length - 1);
  const yForValue = (value) => plotBottom - ((value - minValue) / valueRange) * plotHeight;
  const expensesPoints = weeklySpending.map((day, index) => (
    `${xForIndex(index)},${yForValue(day.expenses)}`
  )).join(' ');
  const balancePoints = hasBalance
    ? weeklySpending.map((day, index) => (
        `${xForIndex(index)},${yForValue(getBalance(day))}`
      )).join(' ')
    : '';

  return (
    <>
      <svg
        className="weekly-trend-chart"
        viewBox={`0 0 ${chartWidth} 190`}
        role="img"
        aria-label="Seven-day chart of daily expenses and available balance"
      >
        {[0, 1, 2, 3].map((line) => {
          const y = plotTop + (plotHeight * line) / 3;
          return <line key={line} className="chart-gridline" x1={plotLeft} x2={chartWidth - plotLeft} y1={y} y2={y} />;
        })}
        {weeklySpending.map((day, index) => {
          const x = xForIndex(index);
          const expenseY = yForValue(day.expenses);
          const zeroY = yForValue(0);
          return (
            <rect
              key={`bar-${day.isoDate}`}
              className="weekly-expense-bar"
              x={x - 10}
              y={Math.min(expenseY, zeroY)}
              width="20"
              height={Math.max(2, Math.abs(zeroY - expenseY))}
              rx="4"
            >
              <title>{`${formatDate(day.isoDate, dateFormat)}: ${formatCurrency(day.expenses)} spent`}</title>
            </rect>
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
          return (
            <g key={day.isoDate}>
              <circle className="weekly-expense-point" cx={x} cy={expenseY} r="3.5">
                <title>{`${formatDate(day.isoDate, dateFormat)}: Daily expense ${formatCurrency(day.expenses)}`}</title>
              </circle>
              {hasBalance ? (
                <circle className="weekly-budget-point" cx={x} cy={balanceY} r="3.5">
                  <title>{`${formatDate(day.isoDate, dateFormat)}: Available balance ${formatCurrency(dayBalance)}`}</title>
                </circle>
              ) : null}
              <text className="weekly-chart-date" x={x} y="174" textAnchor="middle">
                {axisLabel}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="weekly-chart-legend" aria-label="Chart legend">
        <span><i className="weekly-legend-dot expense-dot" />Expenses</span>
        <span><i className="weekly-legend-dot budget-dot" />{hasBalance ? 'Available Balance' : 'Balance not set'}</span>
      </div>
    </>
  );
}
