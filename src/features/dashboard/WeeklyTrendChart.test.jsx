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
});
