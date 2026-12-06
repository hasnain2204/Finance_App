import { useState } from 'react';
import { Bell, ShieldCheck, Clock, AlertTriangle } from 'lucide-react';
import { BackHeader, StatusMessage } from '../../components/ui';
import { useI18n } from '../../i18n';

export function NotificationsScreen({
  notificationsEnabled = false,
  onSaveNotifications,
  onBack
}) {
  const { t } = useI18n();
  const [enabled, setEnabled] = useState(Boolean(notificationsEnabled));
  const [status, setStatus] = useState({ type: 'idle', message: '' });

  const handleToggle = async () => {
    const nextState = !enabled;
    setEnabled(nextState);
    if (onSaveNotifications) {
      const result = await onSaveNotifications(nextState);
      if (result && result.error) {
        setStatus({ type: 'error', message: result.error });
      } else {
        setStatus({
          type: 'success',
          message: nextState ? t('Basic notifications enabled.') : t('Notifications turned off.')
        });
      }
    }
  };

  return (
    <main className="account-shell">
      <BackHeader title="Notifications" onBack={onBack} backLabel="Back to More" />

      <section className="notifications-screen-content">
        <div className="notifications-hero-card">
          <div className="notifications-hero-icon" aria-hidden="true">
            <Bell size={28} strokeWidth={2.2} />
          </div>
          <h2>{t('Notification Alerts')}</h2>
          <p>
            {t('Stay on top of your daily spending and budget limits with local device reminders.')}
          </p>
        </div>

        <section className="preferences-notification-card">
          <div className="preferences-notification-row">
            <div>
              <strong className="notifications-toggle-label">{t('Basic Notifications')}</strong>
              <span className="notifications-toggle-sub">
                {enabled ? t('Active · Reminders enabled') : t('Disabled · No alerts')}
              </span>
            </div>
            <button
              type="button"
              className="preferences-toggle"
              role="switch"
              aria-checked={enabled}
              aria-label={t('Toggle basic notifications')}
              onClick={handleToggle}
            >
              <span />
            </button>
          </div>
        </section>

        <section className="notifications-feature-list" aria-label={t('Included notification features')}>
          <div className="notifications-feature-item">
            <Clock size={20} className="notifications-feature-icon" />
            <div>
              <strong>{t('Daily Expense Reminder')}</strong>
              <p>{t('Evening reminder to review and log your daily spending.')}</p>
            </div>
          </div>

          <div className="notifications-feature-item">
            <AlertTriangle size={20} className="notifications-feature-icon" />
            <div>
              <strong>{t('Budget Overrun Warnings')}</strong>
              <p>{t('Alerts when monthly expenses reach 80% or 100% of your budget.')}</p>
            </div>
          </div>

          <div className="notifications-feature-item">
            <ShieldCheck size={20} className="notifications-feature-icon" />
            <div>
              <strong>{t('100% Private & Local')}</strong>
              <p>{t('All reminders trigger locally on your device. Zero cloud tracking or spam.')}</p>
            </div>
          </div>
        </section>

        <StatusMessage type={status.type} message={status.message} />
      </section>
    </main>
  );
}
