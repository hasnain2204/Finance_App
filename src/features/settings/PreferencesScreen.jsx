import { dateFormatOptions, formatDate } from '../../lib/finance';
import { BackHeader, StatusMessage, ThemedSelect } from '../../components/ui';
import { useI18n } from '../../i18n';

export function PreferencesScreen({
  preferenceDateFormatDraft,
  setPreferenceDateFormatDraft,
  preferenceNotificationsDraft,
  setPreferenceNotificationsDraft,
  preferenceSaveStatus,
  setPreferenceSaveStatus,
  onSave,
  onBack
}) {
  const { t } = useI18n();
  return (
    <main className="account-shell">
      <BackHeader title="Preferences" onBack={onBack} backLabel="Back to More" />

      <form className="preferences-content" onSubmit={onSave}>
        <div className="preferences-date-field">
          <label htmlFor="date-format">{t('Date Format')}</label>
          <ThemedSelect
            id="date-format"
            name="dateFormat"
            label={t('Date Format')}
            value={preferenceDateFormatDraft}
            onChange={(event) => {
              setPreferenceDateFormatDraft(event.target.value);
              setPreferenceSaveStatus({ type: 'idle', message: '' });
            }}
            options={dateFormatOptions}
          />
          <span className="preferences-date-example">
            {t('Example:')} {formatDate(new Date(2026, 9, 3), preferenceDateFormatDraft)}
          </span>
        </div>

        <section className="preferences-notification-card">
          <h2>{t('Notifications')}</h2>
          <div className="preferences-notification-row">
            <span>{t('Basic notifications')} · {preferenceNotificationsDraft ? t('On') : t('Off')}</span>
            <button
              type="button"
              className="preferences-toggle"
              role="switch"
              aria-checked={preferenceNotificationsDraft}
              aria-label={t('Basic notifications')}
              onClick={() => {
                setPreferenceNotificationsDraft((current) => !current);
                setPreferenceSaveStatus({ type: 'idle', message: '' });
              }}
            >
              <span />
            </button>
          </div>
          <p>{t('Basic notifications only. No advanced alerts or predictions.')}</p>
        </section>

        <button type="submit" className="primary-action full preferences-save-button">
          {t('Save preferences')}
        </button>
        <StatusMessage type={preferenceSaveStatus.type} message={preferenceSaveStatus.message} />
      </form>
    </main>
  );
}
