import { ChevronRight } from 'lucide-react';
import { StatusMessage } from '../../components/ui';
import { useI18n } from '../../i18n';

export function MoreScreen({
  status,
  onOpenCloudAccount,
  onOpenAccount,
  onOpenPaymentMethods,
  onOpenBudgetTypes,
  onOpenExport,
  onOpenRestore,
  onOpenCloudSync,
  onOpenCurrency,
  onOpenLanguage,
  onOpenAppearance,
  onOpenPreferences,
  onOpenDateFormat,
  onOpenNotifications,
  onOpenHelp,
  onOpenAbout,
  onOpenPrivacySecurity
}) {
  const { t } = useI18n();
  return (
    <div className="more-page">
      <section className="more-group" aria-label={t('Settings and options')}>
        <button type="button" className="more-row" onClick={onOpenCloudAccount}>
          <span>{t('Account')}</span>
          <ChevronRight className="more-chevron" size={20} />
        </button>
        <button type="button" className="more-row" onClick={onOpenAccount}>
          <span>{t('Categories')}</span>
          <ChevronRight className="more-chevron" size={20} />
        </button>
        <button type="button" className="more-row" onClick={onOpenPaymentMethods}>
          <span>{t('Payment Methods')}</span>
          <ChevronRight className="more-chevron" size={20} />
        </button>
        <button type="button" className="more-row" onClick={onOpenBudgetTypes}>
          <span>{t('Budget Types')}</span>
          <ChevronRight className="more-chevron" size={20} />
        </button>
        <button type="button" className="more-row" onClick={onOpenExport}>
          <span>{t('Export Data')}</span>
          <ChevronRight className="more-chevron" size={20} />
        </button>
        <button type="button" className="more-row" onClick={onOpenRestore}>
          <span>{t('Restore Data')}</span>
          <ChevronRight className="more-chevron" size={20} />
        </button>
        <button type="button" className="more-row" onClick={onOpenCloudSync}>
          <span>{t('Cloud Sync')}</span>
          <ChevronRight className="more-chevron" size={20} />
        </button>
        <button type="button" className="more-row" onClick={onOpenPrivacySecurity}>
          <span>{t('Privacy & Security')}</span>
          <ChevronRight className="more-chevron" size={20} />
        </button>
        <button type="button" className="more-row" onClick={onOpenCurrency}>
          <span>{t('Currency')}</span>
          <ChevronRight className="more-chevron" size={20} />
        </button>
        <button type="button" className="more-row" onClick={onOpenLanguage}>
          <span>{t('Language')}</span>
          <ChevronRight className="more-chevron" size={20} />
        </button>
        <button type="button" className="more-row" onClick={onOpenAppearance}>
          <span>{t('Appearance')}</span>
          <ChevronRight className="more-chevron" size={20} />
        </button>
        <button type="button" className="more-row" onClick={onOpenDateFormat || onOpenPreferences}>
          <span>{t('Date Format')}</span>
          <ChevronRight className="more-chevron" size={20} />
        </button>
        <button type="button" className="more-row" onClick={onOpenNotifications || onOpenPreferences}>
          <span>{t('Notifications')}</span>
          <ChevronRight className="more-chevron" size={20} />
        </button>
        <button type="button" className="more-row" onClick={onOpenAbout}>
          <span>{t('About')}</span>
          <ChevronRight className="more-chevron" size={20} />
        </button>
        <button type="button" className="more-row" onClick={onOpenHelp}>
          <span>{t('Help & FAQ')}</span>
          <ChevronRight className="more-chevron" size={20} />
        </button>
      </section>

      {status?.message ? (
        <StatusMessage type={status.type} message={status.message} />
      ) : null}
    </div>
  );
}
