import { ShieldCheck, WalletCards } from 'lucide-react';
import { useState } from 'react';
import { StatusMessage } from '../../components/ui';
import { enableCloudSyncForAccount } from '../../services/useSupabaseAuth';
import { useI18n } from '../../i18n';

export function OnboardingScreen({
  onboardingName,
  setOnboardingName,
  status,
  auth,
  sync,
  onContinue
}) {
  const { t } = useI18n();
  const [authTab, setAuthTab] = useState('verify');
  const [passwordMode, setPasswordMode] = useState('sign-up');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState('');

  const handleSendVerificationLink = async (event) => {
    event.preventDefault();
    if (!email.trim()) {
      setFormError('Enter an email address.');
      return;
    }
    setFormError('');
    if (!auth?.isConfigured) return;
    const res = await auth.sendEmailVerificationLink(email);
    const connectedUserId = res?.data?.user?.id || res?.data?.session?.user?.id;
    if (connectedUserId) {
      await enableCloudSyncForAccount(sync, connectedUserId);
    }
  };

  const handlePasswordAuth = async (event) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      setFormError('Enter your email and password.');
      return;
    }
    if (password.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }
    setFormError('');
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
          <h1>{t('Welcome')}</h1>
          <p>{t('Personal Finance Management and Record App')}</p>
        </div>

        <section className="onboarding-form">
          <h3>{t('Basic setup')}</h3>

          <label htmlFor="onboarding-name">{t('Your name')}</label>
          <input
            id="onboarding-name"
            value={onboardingName}
            onChange={(event) => setOnboardingName(event.target.value)}
            placeholder={t('Name (optional)')}
            autoComplete="name"
          />

          <div className="onboarding-email-section">
            <div>
              <strong>{t('Verify Email')}</strong>
            </div>
            {connectedEmail ? (
              <p className="onboarding-email-verified" role="status">
                <ShieldCheck size={18} aria-hidden="true" />
                {auth.user.email_confirmed_at ? t('Verified') : t('Account connected')}: {connectedEmail}
              </p>
            ) : (
              <div className="onboarding-auth-stack">
                <div className="onboarding-auth-tabs" role="tablist" aria-label={t('Account connection method')}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authTab === 'verify'}
                    className={`onboarding-auth-tab ${authTab === 'verify' ? 'active' : ''}`}
                    onClick={() => setAuthTab('verify')}
                  >
                    {t('Verify')}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authTab === 'password'}
                    className={`onboarding-auth-tab ${authTab === 'password' ? 'active' : ''}`}
                    onClick={() => setAuthTab('password')}
                  >
                    {t('Sign')}
                  </button>
                </div>

                {authTab === 'verify' ? (
                  <form className="onboarding-email-form" onSubmit={handleSendVerificationLink} noValidate>
                    <input
                      id="onboarding-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      aria-label={t('Email address')}
                      placeholder="you@gmail.com"
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        setFormError('');
                      }}
                      required
                    />
                    <button
                      type="submit"
                      className="secondary-button"
                      disabled={!auth?.isConfigured || auth.actionLoading}
                    >
                      {!auth?.isConfigured
                        ? t('Email verification unavailable')
                        : auth.actionLoading
                          ? t('Sending link…')
                          : t('Verify')}
                    </button>
                  </form>
                ) : (
                  <form className="onboarding-email-form" onSubmit={handlePasswordAuth} noValidate>
                    <input
                      id="onboarding-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      aria-label={t('Email address')}
                      placeholder="you@gmail.com"
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        setFormError('');
                      }}
                      required
                    />
                    <input
                      id="onboarding-password"
                      name="password"
                      type="password"
                      minLength={6}
                      autoComplete={passwordMode === 'sign-up' ? 'new-password' : 'current-password'}
                      aria-label={t('Password')}
                      placeholder={t('Password')}
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        setFormError('');
                      }}
                      required
                    />
                    <button
                      type="submit"
                      className="secondary-button"
                      disabled={!auth?.isConfigured || auth.actionLoading}
                    >
                      {auth?.actionLoading
                        ? (passwordMode === 'sign-up' ? t('Creating account…') : t('Signing in…'))
                        : (passwordMode === 'sign-up' ? t('Create account') : t('Sign in'))}
                    </button>
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => setPasswordMode((current) => current === 'sign-up' ? 'sign-in' : 'sign-up')}
                      disabled={auth?.actionLoading}
                    >
                      {passwordMode === 'sign-up' ? t('Already have an account? Sign in') : t('New user? Create account')}
                    </button>
                  </form>
                )}

                {formError ? <p className="cloud-auth-error" role="alert">{t(formError)}</p> : null}
                {auth?.actionError ? <p className="cloud-auth-error" role="alert">{t(auth.actionError)}</p> : null}
                {auth?.message ? <p className="cloud-auth-message" role="status">{t(auth.message)}</p> : null}
              </div>
            )}
          </div>

          <button type="button" className="link-button onboarding-skip" onClick={onContinue}>
            {t('Skip')}
          </button>
          <StatusMessage type={status.type} message={status.message} />
        </section>
      </section>
    </main>
  );
}
