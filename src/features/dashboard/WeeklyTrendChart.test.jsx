import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WeeklyTrendChart } from './WeeklyTrendChart';

describe('WeeklyTrendChart', () => {
  it('displays compact day/month axis labels and Available Balance legend without Budget line', () => {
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
    expect(screen.getByText('Available Balance')).toBeTruthy();
    expect(screen.queryByText('Budget')).toBeNull();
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
  });
});
