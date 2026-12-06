import { AppLogo, BackHeader } from '../../components/ui';
import { currencyMap } from '../../lib/finance';

export function AboutScreen({ preferences, onBack }) {
  const activeCurrency = preferences?.currency || 'PKR';
  const currencyMeta = currencyMap[activeCurrency] || { name: activeCurrency, symbol: activeCurrency };

  return (
    <main className="account-shell">
      <BackHeader title="About" onBack={onBack} backLabel="Back to More" />

      <section className="about-content">
        <article className="about-intro-card">
          <AppLogo size={52} className="about-brand-icon" />
          <h2>PWS — Personal Wallet &amp; Spending</h2>
          <p className="about-tagline">Manage your money simply.</p>
          <p className="about-description">A simple, offline-first personal finance &amp; budget companion with encrypted cloud sync.</p>
        </article>

        <section className="more-group about-details" aria-label="App information">
          <div className="more-row">
            <span>Version</span>
            <span className="more-row-value">2.0.0</span>
          </div>
          <div className="more-row">
            <span>Active Currency</span>
            <span className="more-row-value">{activeCurrency} ({currencyMeta.symbol})</span>
          </div>
          <div className="more-row">
            <span>Appearance</span>
            <span className="more-row-value">
              {preferences?.theme === 'system' ? 'System' : (preferences?.theme === 'dark' || preferences?.lightMode === false ? 'Dark' : 'Light')}
            </span>
          </div>
        </section>
      </section>
    </main>
  );
}
