import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OnboardingScreen } from './OnboardingScreen';

function renderOnboarding(auth = { isConfigured: true, actionLoading: false, sendEmailVerificationLink: vi.fn() }) {
  const onContinue = vi.fn();
  return {
    auth,
    onContinue,
    ...render(
      <OnboardingScreen
        onboardingName=""
        setOnboardingName={vi.fn()}
        status={{ type: 'idle', message: '' }}
        auth={auth}
        onContinue={onContinue}
      />
    )
  };
}

describe('OnboardingScreen email verification', () => {
  it('uses the updated welcome and setup copy without extra info cards', () => {
    renderOnboarding();

    expect(screen.getByRole('heading', { name: 'Welcome' })).toBeTruthy();
    expect(screen.getByText('Personal Finance Management and Record App')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Basic setup' })).toBeTruthy();
    expect(screen.getByText('Verify Email')).toBeTruthy();
    expect(screen.queryByText(/Start now and make it yours/)).toBeNull();
    expect(screen.queryByText(/Your data stays on this device/)).toBeNull();
    expect(screen.queryByText(/Default: PKR/)).toBeNull();
    expect(screen.getByRole('tab', { name: 'Verify' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Sign' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Skip' })).toBeTruthy();
  });

  it('shows why verification is unavailable without an extra tagline below the button', () => {
    renderOnboarding({ isConfigured: false, actionLoading: false });

    const unavailableButton = screen.getByRole('button', { name: 'Email verification unavailable' });
    expect(unavailableButton.disabled).toBe(true);
    expect(screen.queryByText(/Email verification is unavailable until cloud account setup/)).toBeNull();
  });

  it('sends an optional verification link and still allows local onboarding', async () => {
    const { auth, onContinue } = renderOnboarding();
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'user@gmail.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }));

    await waitFor(() => expect(auth.sendEmailVerificationLink).toHaveBeenCalledWith('user@gmail.com'));
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(onContinue).toHaveBeenCalledOnce();
  });

  it('shows a connected address as verified when Supabase confirms it', () => {
    renderOnboarding({
      isConfigured: true,
      actionLoading: false,
      user: { email: 'user@gmail.com', email_confirmed_at: '2026-11-21T00:00:00Z' }
    });

    expect(screen.getByRole('status').textContent).toContain('Verified: user@gmail.com');
    expect(screen.queryByLabelText('Email address')).toBeNull();
  });

  it('allows instant email and password account creation and triggers auto-sync setup', async () => {
    const auth = {
      isConfigured: true,
      actionLoading: false,
      signUp: vi.fn(async () => ({ data: { user: { id: 'u-1', email: 'user@gmail.com' }, session: { user: { id: 'u-1' } } }, error: null })),
      signIn: vi.fn(),
      sendEmailVerificationLink: vi.fn()
    };
    const sync = {
      syncEnabled: false,
      status: { ownerUserId: null },
      setSyncEnabled: vi.fn(async () => true),
      confirmInitialSync: vi.fn(async () => ({ status: 'synced' }))
    };

    render(
      <OnboardingScreen
        onboardingName="Ali"
        setOnboardingName={vi.fn()}
        status={{ type: 'idle', message: '' }}
        auth={auth}
        sync={sync}
        onContinue={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Sign' }));
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'user@gmail.com' } });
    expect(screen.getByPlaceholderText('Password')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Secret123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => expect(auth.signUp).toHaveBeenCalledWith('user@gmail.com', 'Secret123!'));
    await waitFor(() => expect(sync.setSyncEnabled).toHaveBeenCalledWith(true));
    await waitFor(() => expect(sync.confirmInitialSync).toHaveBeenCalledOnce());
  });
});
