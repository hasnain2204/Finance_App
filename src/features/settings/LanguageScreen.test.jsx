import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LanguageScreen } from './LanguageScreen';
import { setLanguage } from '../../i18n';

describe('LanguageScreen', () => {
  afterEach(() => setLanguage('en'));

  it('defaults to English and saves a selected language preference', async () => {
    const onSelectLanguage = vi.fn().mockResolvedValue({ success: true });
    render(
      <LanguageScreen
        onBack={vi.fn()}
        onSelectLanguage={onSelectLanguage}
      />
    );

    expect(screen.getByRole('radio', { name: /English/ }).getAttribute('aria-checked')).toBe('true');

    fireEvent.click(screen.getByRole('radio', { name: /Urdu/ }));

    expect(await screen.findByText(/زبان کی ترجیح محفوظ ہو گئی: اردو/)).toBeTruthy();
    expect(onSelectLanguage).toHaveBeenCalledWith('ur');
    expect(screen.getByRole('radio', { name: /اردو/ }).getAttribute('aria-checked')).toBe('true');
    expect(document.documentElement.dir).toBe('rtl');
  });
});
