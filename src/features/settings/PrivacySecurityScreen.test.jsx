import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrivacySecurityScreen } from './PrivacySecurityScreen';
import { MoreScreen } from './MoreScreen';
import { securityRepository } from '../../services/securityRepository';

describe('Privacy and security settings', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    window.localStorage.clear();
  });

  it('sets the PIN first, then allows app and notes locks to be enabled independently', async () => {
    const onSaveSettings = vi.fn();
    const props = {
      onBack: vi.fn(),
      settings: { appLockEnabled: false, notesLockEnabled: false, pinVerifier: '' },
      onSaveSettings
    };
    const { rerender } = render(
      <PrivacySecurityScreen
        {...props}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Set PIN' }));
    expect(screen.getByRole('form', { name: 'Set PIN' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('New PIN'), { target: { value: '123456' } });
    fireEvent.change(screen.getByLabelText('Confirm PIN'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save PIN' }));

    await waitFor(() => expect(onSaveSettings).toHaveBeenCalledWith(expect.objectContaining({
      pinSalt: expect.any(String),
      pinVerifier: expect.any(String)
    })));
    expect(screen.queryByRole('form', { name: 'Set PIN' })).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('PIN added');
    expect(window.localStorage.getItem('pws-security-settings')).not.toContain('123456');

    rerender(
      <PrivacySecurityScreen
        {...props}
        settings={{ appLockEnabled: false, notesLockEnabled: false, pinVerifier: 'configured' }}
      />
    );
    fireEvent.click(screen.getByRole('switch', { name: 'Lock Notes' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Lock the app' }));
    await waitFor(() => {
      expect(onSaveSettings).toHaveBeenCalledWith({ notesLockEnabled: true });
      expect(onSaveSettings).toHaveBeenCalledWith({ appLockEnabled: true });
    });
  });

  it('enables supported device biometrics after re-authentication', async () => {
    vi.spyOn(securityRepository, 'biometricAvailable').mockResolvedValue(true);
    const enableBiometric = vi.spyOn(securityRepository, 'enableBiometric').mockResolvedValue({
      biometricEnabled: true
    });
    const onSaveSettings = vi.fn();

    render(
      <PrivacySecurityScreen
        onBack={vi.fn()}
        settings={{ appLockEnabled: true, notesLockEnabled: false, biometricEnabled: false, pinVerifier: 'configured' }}
        onSaveSettings={onSaveSettings}
      />
    );

    const biometricSwitch = await screen.findByRole('switch', { name: 'Biometric unlock' });
    expect(biometricSwitch.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(biometricSwitch);

    await waitFor(() => {
      expect(enableBiometric).toHaveBeenCalledOnce();
      expect(onSaveSettings).toHaveBeenCalledWith({ biometricEnabled: true });
    });
    expect(screen.getByRole('status').textContent).toContain('Biometric unlock settings updated.');
  });

  it('explains why biometric unlock is unavailable in a browser', async () => {
    vi.spyOn(securityRepository, 'biometricAvailable').mockResolvedValue(false);

    render(
      <PrivacySecurityScreen
        onBack={vi.fn()}
        settings={{ appLockEnabled: false, notesLockEnabled: false, biometricEnabled: false, pinVerifier: 'configured' }}
        onSaveSettings={vi.fn()}
      />
    );

    expect(await screen.findByText(/Biometric unlock requires the Android app/)).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Biometric unlock' }).disabled).toBe(true);
  });

  it('exposes Privacy & Security from More', () => {
    const onOpenPrivacySecurity = vi.fn();
    render(<MoreScreen status={{ type: 'idle', message: '' }} onOpenPrivacySecurity={onOpenPrivacySecurity} />);

    fireEvent.click(screen.getByRole('button', { name: 'Privacy & Security' }));
    expect(onOpenPrivacySecurity).toHaveBeenCalledOnce();
  });
});
