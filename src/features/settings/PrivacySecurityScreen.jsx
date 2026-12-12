import { useEffect, useState } from 'react';
import { Fingerprint, LockKeyhole, ShieldCheck } from 'lucide-react';
import { BackHeader } from '../../components/ui';
import { securityRepository } from '../../services/securityRepository';
import { useI18n } from '../../i18n';

export function PinUnlockScreen({ title, description, onUnlock, onBiometric, biometricEnabled }) {
  const { t } = useI18n();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleUnlock = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onUnlock(pin);
    } catch (unlockError) {
      setError(t(unlockError?.message || 'Could not verify the PIN.'));
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="security-lock-shell">
      <section className="security-card">
        <span className="security-hero-icon"><LockKeyhole size={28} /></span>
        <h1>{t(title)}</h1>
        <p>{t(description)}</p>
        {biometricEnabled ? (
          <button type="button" className="secondary-button security-biometric-button" onClick={async () => {
            setBusy(true);
            setError('');
            try {
              await onBiometric();
            } catch (unlockError) {
              setError(t(unlockError?.message || 'Biometric authentication was not completed. Use your PIN instead.'));
            } finally {
              setBusy(false);
            }
          }} disabled={busy}>
            <Fingerprint size={19} /> {t('Unlock with biometrics')}
          </button>
        ) : null}
        <form className="security-pin-form" onSubmit={handleUnlock}>
          <label htmlFor="security-unlock-pin">{t('Six-digit PIN')}</label>
          <input
            id="security-unlock-pin"
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            pattern="[0-9]{6}"
            maxLength={6}
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
            required
          />
          {error ? <p className="cloud-auth-error" role="alert">{error}</p> : null}
          <button className="primary-action full" type="submit" disabled={busy || pin.length !== 6}>
            {busy ? t('Verifying…') : t('Unlock')}
          </button>
        </form>
      </section>
    </main>
  );
}

export function PrivacySecurityScreen({ onBack, settings, onSaveSettings }) {
  const { t } = useI18n();
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [isSettingPin, setIsSettingPin] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [status, setStatus] = useState({ type: '', message: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    securityRepository.biometricAvailable()
      .then(setBiometricAvailable)
      .catch((error) => setStatus({ type: 'error', message: t(error?.message || 'Could not check biometric availability.') }));
  }, []);

  const setLock = async (key, enabled) => {
    setStatus({ type: '', message: '' });
    if (enabled && !settings.pinVerifier) {
      setIsSettingPin(true);
      setStatus({ type: 'success', message: t('Add a PIN, then choose which locks to enable.') });
      return;
    }
    try {
      await onSaveSettings({ [key]: enabled });
      setStatus({ type: 'success', message: t('{label} {state}.', {
        label: t(key === 'appLockEnabled' ? 'App lock' : 'Notes lock'),
        state: t(enabled ? 'enabled' : 'disabled')
      }) });
    } catch (error) {
      setStatus({ type: 'error', message: t(error?.message || 'Could not update lock settings.') });
    }
  };

  const savePin = async (event) => {
    event.preventDefault();
    if (pin !== confirmPin) {
      setStatus({ type: 'error', message: t('The PINs do not match.') });
      return;
    }
    setBusy(true);
    try {
      const next = await securityRepository.setPin(pin);
      await onSaveSettings({ pinSalt: next.pinSalt, pinVerifier: next.pinVerifier });
      setPin('');
      setConfirmPin('');
      setIsSettingPin(false);
      setStatus({ type: 'success', message: t('PIN added. Enable app lock, Notes lock, or both.') });
    } catch (error) {
      setStatus({ type: 'error', message: t(error?.message || 'Could not set the PIN.') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="account-shell">
      <BackHeader title="Privacy & Security" onBack={onBack} backLabel="Back to More" />
      <section className="security-settings-content">
        <div className="security-intro-card">
          <span className="security-hero-icon"><ShieldCheck size={26} /></span>
          <div>
            <h2>{t('Choose your locks')}</h2>
            <p>{t('Lock the app, Notes, or both.')}</p>
          </div>
        </div>

        <section className="security-card" aria-labelledby="app-security-title">
          <p className="eyebrow">{t('App security')}</p>
          <div className="security-setting-row">
            <div>
              <strong id="app-security-title">{t('Lock the app')}</strong>
              <p>{t('Lock when reopening.')}</p>
            </div>
            <button type="button" className="preferences-toggle" role="switch" aria-checked={settings.appLockEnabled}             aria-label={t('Lock the app')} onClick={() => setLock('appLockEnabled', !settings.appLockEnabled)}>
              <span />
            </button>
          </div>
        </section>

        <section className="security-card" aria-labelledby="notes-security-title">
          <p className="eyebrow">{t('Notes security')}</p>
          <div className="security-setting-row">
            <div>
              <strong id="notes-security-title">{t('Lock Notes')}</strong>
              <p>{t('Lock before opening Notes.')}</p>
            </div>
            <button type="button" className="preferences-toggle" role="switch" aria-checked={settings.notesLockEnabled}             aria-label={t('Lock Notes')} onClick={() => setLock('notesLockEnabled', !settings.notesLockEnabled)}>
              <span />
            </button>
          </div>
        </section>

        <section className="security-card" aria-labelledby="unlock-method-title">
          <p className="eyebrow">{t('Unlock method')}</p>
          <div className="security-setting-row">
            <div>
              <strong id="unlock-method-title">{t('Six-digit PIN')}</strong>
              <p>{settings.pinVerifier ? t('Use it to unlock protected areas.') : t('Required to turn on a lock.')}</p>
            </div>
            <button type="button" className="secondary-button security-pin-action" onClick={() => setIsSettingPin(true)}>
              {settings.pinVerifier ? t('Change PIN') : t('Set PIN')}
            </button>
          </div>
          <div className="security-setting-row">
            <div>
              <strong>{t('Biometric unlock')}</strong>
              <p>
                {!settings.pinVerifier
                  ? t('Set a PIN before enabling biometric unlock.')
                  : biometricAvailable
                    ? t('Use your device’s fingerprint or face authentication, with PIN fallback.')
                    : t('Biometric unlock requires the Android app and a biometric configured on this device.')}
              </p>
            </div>
            <button
              type="button"
              className="preferences-toggle"
              role="switch"
              aria-checked={settings.biometricEnabled}
              aria-label={t('Biometric unlock')}
              disabled={busy || (!settings.pinVerifier && !settings.biometricEnabled) || (!biometricAvailable && !settings.biometricEnabled)}
              onClick={async () => {
                setBusy(true);
                setStatus({ type: '', message: '' });
                try {
                  if (settings.biometricEnabled) {
                    await onSaveSettings({ biometricEnabled: false });
                  } else {
                    const next = await securityRepository.enableBiometric();
                    await onSaveSettings({ biometricEnabled: next.biometricEnabled });
                  }
                  setStatus({ type: 'success', message: t('Biometric unlock settings updated.') });
                } catch (error) {
                  setStatus({ type: 'error', message: t(error?.message || 'Could not update biometric settings.') });
                } finally {
                  setBusy(false);
                }
              }}
            >
              <span />
            </button>
          </div>
        </section>

        <p className="security-disclaimer">{t('PIN is an app access gate, not encryption. Local data is not encrypted at rest.')}</p>
        {status.message ? <p className={status.type === 'error' ? 'cloud-auth-error' : 'cloud-auth-message'} role={status.type === 'error' ? 'alert' : 'status'}>{t(status.message)}</p> : null}

        {isSettingPin ? (
          <form className="security-card security-pin-form" onSubmit={savePin} aria-label={t('Set PIN')}>
            <h2>{settings.pinVerifier ? t('Change PIN') : t('Set PIN')}</h2>
            <p>{t('Enter six digits, then confirm.')}</p>
            <label htmlFor="security-new-pin">{t('New PIN')}</label>
            <input id="security-new-pin" type="password" inputMode="numeric" autoComplete="new-password" pattern="[0-9]{6}" maxLength={6} value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 6))} required />
            <label htmlFor="security-confirm-pin">{t('Confirm PIN')}</label>
            <input id="security-confirm-pin" type="password" inputMode="numeric" autoComplete="new-password" pattern="[0-9]{6}" maxLength={6} value={confirmPin} onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, '').slice(0, 6))} required />
            <div className="security-pin-actions">
              <button type="button" className="dialog-cancel" onClick={() => { setIsSettingPin(false); setPin(''); setConfirmPin(''); }}>{t('Cancel')}</button>
              <button type="submit" className="primary-action" disabled={busy || pin.length !== 6 || confirmPin.length !== 6}>{busy ? t('Saving…') : t('Save PIN')}</button>
            </div>
          </form>
        ) : null}
      </section>
    </main>
  );
}
