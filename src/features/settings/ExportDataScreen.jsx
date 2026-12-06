import { useState } from 'react';
import { Download, FileText, Trash2 } from 'lucide-react';
import { BackHeader, ConfirmDialog } from '../../components/ui';
import { useI18n } from '../../i18n';

export function ExportDataScreen({
  status,
  accountEmail,
  accountUserId,
  isClearingData = false,
  syncBusy = false,
  onExportPdf,
  onExportJson,
  onClearData,
  onBack
}) {
  const { t } = useI18n();
  const [confirmClear, setConfirmClear] = useState(false);
  const clearCloudData = Boolean(accountUserId);

  return (
    <main className="account-shell">
      <BackHeader title="Export Data" onBack={onBack} backLabel="Back to More" />

      <section className="export-data-content">
        <div className="export-secondary-actions" aria-label={t('Finance data actions')}>
          <button
            type="button"
            className="secondary-button export-data-button"
            onClick={onExportJson}
          >
            <Download size={18} /> {t('Export JSON Backup')}
          </button>
          <button
            type="button"
            className="secondary-button export-data-button"
            onClick={() => setConfirmClear(true)}
            disabled={isClearingData || syncBusy}
          >
            <Trash2 size={18} aria-hidden="true" />
            {isClearingData ? t('Clearing Data…') : clearCloudData ? t('Clear Local & Cloud Data') : t('Clear Local Data')}
          </button>
        </div>
        <p className="export-data-footnote">
          {t('Signed-out JSON backups include this device’s finance data and local Notes. When signed in, JSON includes finance/preferences only and is allowed only when this device is bound to that account; untagged local Notes are excluded. Local finance rows are not individually account-tagged, so signed-out, offline, or previously imported records cannot be filtered by Supabase account. PIN/app-lock/biometric settings are not backed up.')}
        </p>

        <section className="more-group export-data-card" aria-labelledby="pdf-statement-heading">
          <h2 id="pdf-statement-heading" className="more-group-title">{t('PDF Statement')}</h2>
          <div className="more-row">
            <span>{t('Format')}</span>
            <span className="more-row-value">{t('PDF Document')}</span>
          </div>
          <div className="more-row">
            <span>{t('Summary')}</span>
            <span className="more-row-value">{t('KPI Cards & Category Breakdown')}</span>
          </div>
          <div className="more-row">
            <span>{t('Ledger')}</span>
            <span className="more-row-value">{t('Full transaction history')}</span>
          </div>

          <button
            type="button"
            className="primary-action full export-data-button"
            onClick={onExportPdf}
          >
            <FileText size={18} /> {t('Export PDF Statement')}
          </button>
        </section>

        {status.message ? (
          <p className={`export-data-status ${status.type}`} role={status.type === 'error' ? 'alert' : 'status'}>
            {status.type === 'success' ? <span aria-hidden="true">✓ </span> : null}
            {t(status.message, status.messageParams)}
          </p>
        ) : null}
      </section>

      <ConfirmDialog
        open={confirmClear}
        titleId="clear-finance-data-title"
        title={clearCloudData ? 'Clear local and cloud finance data?' : 'Clear local finance data?'}
        description={clearCloudData
          ? t('This permanently clears all finance data on this device and all finance rows owned by {account} in Supabase. It also clears this device’s local Notes, Note history, and templates. The Supabase Auth account and this device’s PIN/app-lock/biometric settings remain. Other devices are not wiped; their local records remain and may be uploaded if cloud sync is later resumed there.', {
            account: accountEmail || t('the currently signed-in account')
          })
          : 'This permanently clears all finance data and local Notes, Note history, and templates on this device, including unbound/offline device data. No cloud account data or PIN/app-lock/biometric settings will be changed.'}
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          setConfirmClear(false);
          onClearData?.(accountUserId || null);
        }}
        confirmLabel={isClearingData ? 'Clearing…' : 'Clear Data'}
        confirmClassName="dialog-delete"
      />
    </main>
  );
}
