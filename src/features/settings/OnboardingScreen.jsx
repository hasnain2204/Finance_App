import { ShieldCheck, WalletCards } from 'lucide-react';
import { useState } from 'react';
import { StatusMessage } from '../../components/ui';
import { enableCloudSyncForAccount } from '../../services/useSupabaseAuth';

export function OnboardingScreen({
  onboardingName,
  setOnboardingName,
  status,
  auth,
  sync,
  onContinue
}) {
  const [authTab, setAuthTab] = useState('link');
  const [passwordMode, setPasswordMode] = useState('sign-up');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSendVerificationLink = async (event) => {
    event.preventDefault();
    if (!auth?.isConfigured) return;
    const res = await auth.sendEmailVerificationLink(email);
    const connectedUserId = res?.data?.user?.id || res?.data?.session?.user?.id;
    if (connectedUserId) {
      await enableCloudSyncForAccount(sync, connectedUserId);
    }
  };

  const handlePasswordAuth = async (event) => {
    event.preventDefault();
    if (!auth?.isConfigured) return;
    const res = passwordMode === 'sign-up'
      ? await auth.signUp(email, password)
      : await auth.signIn(email, password);
    const connectedUserId = res?.data?.user?.id || res?.data?.session?.user?.id;
    if (!res?.error && connectedUserId) {
      await enableCloudSyncForAccount(sync, connectedUserId);
    }
    setPassword('');
  };

  const connectedEmail = auth?.user?.email;

  return (
    <main className="onboarding-shell">
      <section className="onboarding-content">
        <div className="onboarding-hero">
          <span className="onboarding-icon"><WalletCards size={100} strokeWidth={1.75} /></span>
          <h1>Welcome to PWS</h1>
          <p>Manage your money here!</p>
        </div>

        <section className="onboarding-form">
          <h3>
            Basic setup
            <p className="onboarding-helper">Start now and make it yours!</p>
          </h3>

          <label htmlFor="onboarding-name">Your name</label>
          <input
            id="onboarding-name"
            value={onboardingName}
            onChange={(event) => setOnboardingName(event.target.value)}
            placeholder="Name (optional)"
            autoComplete="name"
          />

          <div className="onboarding-email-section">
            <div>
              <strong>Email verification <span>Optional</span></strong>
              <p>Verify a Gmail or other email address to connect an account. Your finance data stays on this device unless you enable cloud sync.</p>
            </div>
            {connectedEmail ? (
              <p className="onboarding-email-verified" role="status">
                <ShieldCheck size={18} aria-hidden="true" />
                {auth.user.email_confirmed_at ? 'Verified' : 'Account connected'}: {connectedEmail}
              </p>
            ) : (
              <div className="onboarding-auth-stack">
                <div className="onboarding-auth-tabs" role="tablist" aria-label="Account connection method">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authTab === 'link'}
                    className={`onboarding-auth-tab ${authTab === 'link' ? 'active' : ''}`}
                    onClick={() => setAuthTab('link')}
                  >
                    Verification link
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authTab === 'password'}
                    className={`onboarding-auth-tab ${authTab === 'password' ? 'active' : ''}`}
                    onClick={() => setAuthTab('password')}
                  >
                    Email &amp; Password
                  </button>
                </div>

                {authTab === 'link' ? (
                  <form className="onboarding-email-form" onSubmit={handleSendVerificationLink}>
                    <label htmlFor="onboarding-email">Email address</label>
                    <input
                      id="onboarding-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@gmail.com"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      required
                    />
                    <button
                      type="submit"
                      className="secondary-button"
                      disabled={!auth?.isConfigured || auth.actionLoading}
                    >
                      {auth?.actionLoading ? 'Sending link…' : 'Send verification link'}
                    </button>
                  </form>
                ) : (
                  <form className="onboarding-email-form" onSubmit={handlePasswordAuth}>
                    <label htmlFor="onboarding-email">Email address</label>
                    <input
                      id="onboarding-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@gmail.com"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      required
                    />
                    <label htmlFor="onboarding-password">Password</label>
                    <input
                      id="onboarding-password"
                      name="password"
                      type="password"
                      minLength={6}
                      autoComplete={passwordMode === 'sign-up' ? 'new-password' : 'current-password'}
                      placeholder="At least 6 characters"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      required
                    />
                    <button
                      type="submit"
                      className="secondary-button"
                      disabled={!auth?.isConfigured || auth.actionLoading}
                    >
                      {auth?.actionLoading
                        ? (passwordMode === 'sign-up' ? 'Creating account…' : 'Signing in…')
                        : (passwordMode === 'sign-up' ? 'Create account' : 'Sign in')}
                    </button>
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => setPasswordMode((current) => current === 'sign-up' ? 'sign-in' : 'sign-up')}
                      disabled={auth?.actionLoading}
                    >
                      {passwordMode === 'sign-up' ? 'Already have an account? Sign in' : 'New user? Create account'}
                    </button>
                  </form>
                )}

                {!auth?.isConfigured ? (
                  <p className="onboarding-email-help" role="status">
                    Email verification is unavailable until cloud account setup is configured. You can still continue and use the app offline.
                  </p>
                ) : null}
                {auth?.actionError ? <p className="cloud-auth-error" role="alert">{auth.actionError}</p> : null}
                {auth?.message ? <p className="cloud-auth-message" role="status">{auth.message}</p> : null}
              </div>
            )}
          </div>

          <div className="privacy-note">
            <ShieldCheck size={24} />
            <div>
              <strong>Your data stays on this device</strong>
              <span>Works offline.</span>
            </div>
          </div>

          <button type="button" className="primary-action full onboarding-button" onClick={onContinue}>
            Continue
          </button>
          <StatusMessage type={status.type} message={status.message} />
          <p className="currency-label">Default: PKR · Customize currency &amp; theme anytime in More</p>
        </section>
      </section>
    </main>
  );
}
