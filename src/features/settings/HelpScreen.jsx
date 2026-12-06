import { BackHeader } from '../../components/ui';
import { useI18n } from '../../i18n';

export function HelpScreen({ onBack }) {
  const { t } = useI18n();
  return (
    <main className="account-shell">
      <BackHeader title="Help & FAQ" onBack={onBack} backLabel="Back to More" />

      <section className="help-faq-list" aria-label={t('Frequently asked questions')}>
        <article className="help-faq-item">
          <h2>{t('1. How is my available balance calculated?')}</h2>
          <p>{t('Cumulative Budget − Total Expenses = Available Balance. If an overall budget is not set, available balance displays as Not set.')}</p>
        </article>
        <article className="help-faq-item">
          <h2>{t('2. Does PFA work completely offline?')}</h2>
          <p>{t('Yes. All your transactions, budgets, categories, and analytics are stored locally on your device. You can track your expenses anywhere without internet.')}</p>
        </article>
        <article className="help-faq-item">
          <h2>{t('3. How does Cloud Sync work?')}</h2>
          <p>{t('When Cloud Sync is enabled, your data securely syncs to your account. Any newly added transactions automatically sync to the cloud every 30 seconds.')}</p>
        </article>
        <article className="help-faq-item">
          <h2>{t('4. How do I back up or restore my data?')}</h2>
          <p>{t('Go to More → Export Data to download a PDF financial statement, JSON backup, or CSV ledger. Use More → Restore Data to import and recover a JSON backup anytime.')}</p>
        </article>
        <article className="help-faq-item">
          <h2>{t('5. How can I change my currency or date format?')}</h2>
          <p>{t('Open More → Currency to select your preferred global or Asian currency, and More → Date Format to customize date styling across the entire app.')}</p>
        </article>
      </section>
    </main>
  );
}
