import { formatCurrency, fromPaisa } from '../../lib/finance';
import { useI18n } from '../../i18n';

export function MigrationVerificationSummary({ report }) {
  const { t } = useI18n();
  if (!report) return null;
  const amountComparison = (comparison) => (
    t('{amount} source · {destination} SQLite · {result}', {
      amount: formatCurrency(fromPaisa(comparison.source)),
      destination: formatCurrency(fromPaisa(comparison.destination)),
      result: t(comparison.matches ? 'matched' : 'mismatch')
    })
  );

  return (
    <section className="panel migration-verification-card" aria-labelledby="migration-verification-title">
      <h2 id="migration-verification-title">
        {t(report.verified ? 'Migration verification passed' : 'Migration verification needs review')}
      </h2>
      <p>{t('Imported backup version {version}. Amounts are compared in integer paisa.', { version: report.version })}</p>
      <ul>
        {Object.entries(report.counts).map(([collection, comparison]) => (
          <li key={collection}>
            <strong>{t(collection)}:</strong>{' '}
            {comparison.comparable
              ? t('{source} source · {destination} SQLite', { source: comparison.source, destination: comparison.destination })
              : t('{destination} SQLite · not included in this legacy backup', { destination: comparison.destination })}
          </li>
        ))}
      </ul>
      <p>{t('Expense total:')} {amountComparison(report.financial.expenseTotalPaisa)}</p>
      <p>{t('Cumulative budget:')} {amountComparison(report.financial.cumulativeBudgetTotalPaisa)}</p>
      <p>
        {t('Relationships:')} {report.references.matched
          ? t('{count} resolved and matched', { count: report.references.sourceCount })
          : t('relationship verification failed')} · {t('Stable IDs matched:')} {report.identities.syncIdsMatched}/{report.identities.sourceRecords}
      </p>
      {report.skippedIncomeCount ? (
        <p>{t('{count} income transaction(s) were skipped according to the existing backup restore rules.', { count: report.skippedIncomeCount })}</p>
      ) : null}
      {report.warnings.length ? (
        <ul>{report.warnings.map((warning, index) => <li key={`${index}-${warning}`}>{warning}</li>)}</ul>
      ) : null}
    </section>
  );
}
