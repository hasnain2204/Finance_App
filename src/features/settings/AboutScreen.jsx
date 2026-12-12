import { AppLogo, BackHeader } from '../../components/ui';
import { currencyMap } from '../../lib/finance';
import { useI18n } from '../../i18n';

export function AboutScreen({ preferences, onBack }) {
  const { t } = useI18n();
  const activeCurrency = preferences?.currency || 'PKR';
  const currencyMeta = currencyMap[activeCurrency] || { name: activeCurrency, symbol: activeCurrency };

  return (
    <main className="account-shell">
      <BackHeader title="About" onBack={onBack} backLabel="Back to More" />

      <section className="about-content">
        <article className="about-intro-card">
          <AppLogo size={52} className="about-brand-icon" />
          <h2>{t('PFA — Personal Finance App')}</h2>
          <p className="about-tagline">{t('Manage your money simply.')}</p>
          <p className="about-description">{t('A simple, offline-first personal finance & budget companion with encrypted cloud sync.')}</p>
        </article>

        <section className="more-group about-details" aria-label={t('App information')}>
          <div className="more-row">
            <span>{t('Version')}</span>
            <span className="more-row-value">2.1.0</span>
          </div>
          <div className="more-row">
            <span>{t('Active Currency')}</span>
            <span className="more-row-value">{activeCurrency} ({currencyMeta.symbol})</span>
          </div>
          <div className="more-row">
            <span>{t('Appearance')}</span>
            <span className="more-row-value">
              {preferences?.theme === 'system' ? t('System') : (preferences?.theme === 'dark' || preferences?.lightMode === false ? t('Dark') : t('Light'))}
            </span>
          </div>
        </section>
      </section>
    </main>
  );
}
