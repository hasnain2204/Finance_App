import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WeeklyTrendChart } from './WeeklyTrendChart';

describe('WeeklyTrendChart', () => {
  it('can show home chart values without selected-day or metric labels', () => {
    const { container } = render(
      <WeeklyTrendChart
        weeklySpending={[
          { isoDate: '2026-12-05', expenses: 1000, remainingBalance: 4000 },
          { isoDate: '2026-12-06', expenses: 500, remainingBalance: 3500 }
        ]}
        dateFormat="DD MMM YYYY"
        showSelectedDate={false}
        showMetricLabels={false}
        showLegendLabels={false}
      />
    );

    const readout = container.querySelector('.weekly-chart-readout');
    expect(readout.querySelector('.weekly-readout-date')).toBeNull();
    expect(readout.querySelectorAll('small')).toHaveLength(0);
    expect(readout.querySelectorAll('.weekly-readout-pill strong')).toHaveLength(2);
    expect(container.querySelector('.weekly-chart-legend').textContent).toBe('');
  });

  it('displays compact day/month axis labels and Available/Expense legend without a Budget label', () => {
    const weeklySpending = [
      { isoDate: '2026-11-30', expenses: 1000, remainingBalance: 39000 },
      { isoDate: '2026-12-01', expenses: 30000, remainingBalance: 9000 },
      { isoDate: '2026-12-02', expenses: 500, remainingBalance: 8500 },
      { isoDate: '2026-12-03', expenses: 2000, remainingBalance: 6500 },
      { isoDate: '2026-12-04', expenses: 0, remainingBalance: 6500 },
      { isoDate: '2026-12-05', expenses: 1000, remainingBalance: 5500 },
      { isoDate: '2026-12-06', expenses: 500, remainingBalance: 5000 }
    ];

    render(<WeeklyTrendChart weeklySpending={weeklySpending} dateFormat="DD MMM YYYY" />);

    expect(screen.getByText('30 Nov')).toBeTruthy();
    expect(screen.getByText('1 Dec')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByText('6')).toBeTruthy();
    const legend = screen.getByLabelText('Chart legend');
    expect(legend.textContent).toContain('Available');
    expect(legend.textContent).toContain('Expense');
    expect(screen.queryByText('Budget')).toBeNull();
  });

  it('shows the selected compact point values without currency in place of the chart readout', () => {
    const { container } = render(
      <WeeklyTrendChart
        weeklySpending={[
          { isoDate: '2026-12-05', expenses: 1000, remainingBalance: 4000 },
          { isoDate: '2026-12-06', expenses: 1500, remainingBalance: 3500 }
        ]}
        dateFormat="DD MMM YYYY"
        showSelectedDate={false}
        showReadoutMetrics={false}
      />
    );

    expect(container.querySelector('.weekly-chart-readout')).toBeNull();
    expect(container.querySelector('.expense-value-badge text').textContent).toBe('1.5k');
    expect(container.querySelector('.available-value-badge text').textContent).toBe('3.5k');
    expect(container.querySelector('.weekly-chart-legend').textContent).toContain('Available');
    expect(container.querySelector('.weekly-chart-legend').textContent).toContain('Expense');
  });

  it('supports the Balance label used by the home weekly chart', () => {
    render(
      <WeeklyTrendChart
        weeklySpending={[{ isoDate: '2026-12-06', expenses: 0, remainingBalance: 100 }]}
        balanceLegendLabel="Balance"
        balanceNotSetLabel="Balance not set"
      />
    );

    expect(screen.getByLabelText('Chart legend').textContent).toContain('Balance');
  });

  it('renders Y-axis scale ticks, gradient area fill, and updates interactive day readout on tap', async () => {
    const { fireEvent } = await import('@testing-library/react');
    const weeklySpending = [
      { isoDate: '2026-11-30', expenses: 1000, remainingBalance: 39000 },
      { isoDate: '2026-12-01', expenses: 30000, remainingBalance: 9000 },
      { isoDate: '2026-12-02', expenses: 500, remainingBalance: 8500 },
      { isoDate: '2026-12-03', expenses: 2000, remainingBalance: 6500 },
      { isoDate: '2026-12-04', expenses: 0, remainingBalance: 6500 },
      { isoDate: '2026-12-05', expenses: 1000, remainingBalance: 5500 },
      { isoDate: '2026-12-06', expenses: 500, remainingBalance: 5000 }
    ];

    const { container } = render(<WeeklyTrendChart weeklySpending={weeklySpending} dateFormat="DD MMM YYYY" />);

    expect(container.querySelector('.weekly-expense-area')).toBeTruthy();
    expect(screen.getByText('39k')).toBeTruthy();

    const dayReadout = screen.getByTestId('weekly-selected-readout');
    expect(dayReadout.textContent).toContain('06 Dec 2026');
    expect(dayReadout.textContent).toContain('500');

    const dayTrigger = screen.getByRole('button', { name: /Inspect 01 Dec 2026/i });
    fireEvent.click(dayTrigger);
    expect(dayReadout.textContent).toContain('01 Dec 2026');
    expect(dayReadout.textContent).toContain('30,000');
    expect(container.querySelector('.expense-value-badge text').textContent).toBe('30k');
    expect(container.querySelector('.available-value-badge text').textContent).toBe('9k');
  });

  it('scales expenses independently from a much larger available balance', () => {
    const { container } = render(
      <WeeklyTrendChart
        weeklySpending={[
          { isoDate: '2026-12-05', expenses: 250, remainingBalance: 900000 },
          { isoDate: '2026-12-06', expenses: 1000, remainingBalance: 1000000 }
        ]}
        dateFormat="DD MMM YYYY"
      />
    );

    const expensePoint = container.querySelectorAll('.weekly-expense-point')[1];
    const expenseBar = container.querySelectorAll('.weekly-expense-bar')[1];
    expect(Number(expensePoint.getAttribute('cy'))).toBe(14);
    expect(Number(expenseBar.getAttribute('height'))).toBe(136);
    expect(container.querySelector('.available-axis-tick')).toBeTruthy();
  });

  it('keeps invalid chart values from producing invalid SVG coordinates', () => {
    const { container } = render(
      <WeeklyTrendChart
        weeklySpending={[
          { isoDate: '2026-12-05', expenses: Number.NaN, remainingBalance: Number.POSITIVE_INFINITY },
          { isoDate: '2026-12-06', expenses: 500, remainingBalance: -1000 }
        ]}
        dateFormat="DD MMM YYYY"
      />
    );

    expect(container.querySelector('.weekly-trend-chart').innerHTML).not.toMatch(/NaN|Infinity/);
  });
});
