import { CircleAlert, FileUp, ShieldCheck } from 'lucide-react';
import { BackHeader, ConfirmDialog } from '../../components/ui';
import { MigrationVerificationSummary } from './MigrationVerificationSummary';
import { useI18n } from '../../i18n';

export function RestoreDataScreen({
  fileInputRef,
  status,
  setStatus,
  restoreCandidate,
  setRestoreCandidate,
  migrationReport,
  showRestoreConfirm,
  setShowRestoreConfirm,
  isPreparingRestore,
  onFileChange,
  onConfirmRestore,
  onBack
}) {
  const { t } = useI18n();
  return (
    <main className="account-shell">
      <BackHeader title="Restore Data" onBack={onBack} backLabel="Back to More" />

      <section className="export-data-content">
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={onFileChange}
        />
        {status.type === 'success' ? (
          <>
            <div className="export-data-notice">
              <ShieldCheck size={20} aria-hidden="true" />
              <div>
                <strong>{t('Your local records are ready')}</strong>
                <p>{t('The selected backup has replaced the records on this device. No data was sent to a cloud account.')}</p>
              </div>
            </div>
            <MigrationVerificationSummary report={migrationReport} />
            <p className="restore-complete-status" role="status">
              <span aria-hidden="true">✓</span>
              {t('Data restored')}
            </p>
            <button type="button" className="restore-back-button" onClick={onBack}>
              {t('Back to More')}
            </button>
          </>
        ) : status.type === 'error' ? (
          <>
            <section className="restore-error-card" role="alert">
              <CircleAlert className="restore-error-icon" size={22} aria-hidden="true" />
              <h2>{t('Unable to restore data')}</h2>
              <p>{t(status.message || 'Choose a valid PFA backup and try again.')}</p>
              <strong>{t('Your current data is unchanged.')}</strong>
            </section>
            <MigrationVerificationSummary report={migrationReport} />
            <button
              type="button"
              className="primary-action full restore-retry-button"
              onClick={() => {
                setStatus({ type: 'idle', message: '' });
                setRestoreCandidate(null);
                setShowRestoreConfirm(false);
                fileInputRef.current?.click();
              }}
            >
              {t('Choose another file')}
            </button>
            <button
              type="button"
              className="restore-back-button"
              onClick={() => {
                setStatus({ type: 'idle', message: '' });
                setRestoreCandidate(null);
                setShowRestoreConfirm(false);
                onBack();
              }}
            >
              {t('Cancel')}
            </button>
          </>
        ) : (
          <>
            <div className="export-data-notice">
              {restoreCandidate ? <FileUp size={20} aria-hidden="true" /> : <ShieldCheck size={20} aria-hidden="true" />}
              <div>
                <strong>{restoreCandidate ? t('Backup ready to restore') : t('Back up before you restore')}</strong>
                <p>{restoreCandidate
                  ? t('PFA backup selected. Confirmation required before replacing your local records.')
                  : t('Restoring replaces the records currently on this device. Export a backup first so you can recover your existing data.')}</p>
              </div>
            </div>

            <section className="restore-file-card">
              {restoreCandidate ? (
                <button
                  type="button"
                  className="restore-selected-backup"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label={t('Choose a different backup file')}
                >
                  <strong>{t('Selected backup')}</strong>
                  <span>{t('PFA backup · {date}', { date: restoreCandidate.fileDate })}</span>
                </button>
              ) : (
                <>
                  <FileUp className="restore-file-icon" size={22} aria-hidden="true" />
                  <h2>{t('Choose a PFA backup')}</h2>
                  <p>{t('Use a backup previously exported from PFA.')}</p>
                  <button
                    type="button"
                    className="restore-file-button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isPreparingRestore}
                  >
                    {isPreparingRestore ? t('Checking backup…') : t('Choose backup file')}
                  </button>
                </>
              )}
            </section>

            {restoreCandidate ? (
              <button
                type="button"
                className="primary-action full restore-data-button"
                onClick={() => setShowRestoreConfirm(true)}
              >
                {t('Restore Data')}
              </button>
            ) : null}
            {status.message ? (
              <p className={`restore-data-status ${status.type}`} role={status.type === 'error' ? 'alert' : 'status'}>
                {t(status.message)}
              </p>
            ) : null}
            {!restoreCandidate ? (
              <p className="export-data-disclaimer">{t('Select a valid backup to continue. Your current data stays unchanged until you confirm.')}</p>
            ) : null}
          </>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(showRestoreConfirm && restoreCandidate)}
        titleId="restore-confirm-title"
        title={t('Restore backup?')}
        description={Array.isArray(restoreCandidate?.restoreData?.notes)
          ? t('This will replace finance data and local Notes, Note history, and templates on this device. PIN/app-lock/biometric settings remain unchanged.')
          : t('This will replace finance data on this device. This older backup has no Notes data, so existing local Notes remain unchanged. PIN/app-lock/biometric settings remain unchanged.')}
        onCancel={() => setShowRestoreConfirm(false)}
        onConfirm={onConfirmRestore}
        confirmLabel={t('Restore')}
        confirmClassName="restore-confirm-button"
        dialogClassName="restore-confirm-dialog"
      />
    </main>
  );
}
