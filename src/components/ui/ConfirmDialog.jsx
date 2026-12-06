import { Trash2 } from 'lucide-react';
import { useI18n } from '../../i18n';

export function ConfirmDialog({
  open,
  titleId,
  title,
  description,
  onCancel,
  onConfirm,
  confirmLabel = 'Delete',
  confirmClassName = 'dialog-delete',
  dialogClassName = '',
  showTrashIcon = true
}) {
  const { t } = useI18n();
  if (!open) return null;

  return (
    <div className="delete-overlay" role="presentation">
      <section
        className={['delete-dialog', dialogClassName].filter(Boolean).join(' ')}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h2 id={titleId}>{t(title)}</h2>
        {typeof description === 'string' ? <p>{t(description)}</p> : description}
        <div className="delete-dialog-actions">
          <button type="button" className="dialog-cancel" onClick={onCancel}>{t('Cancel')}</button>
          <button type="button" className={confirmClassName} onClick={onConfirm}>
            {showTrashIcon ? <Trash2 size={confirmClassName === 'restore-confirm-button' ? 18 : 17} aria-hidden="true" /> : null}
            {t(confirmLabel)}
          </button>
        </div>
      </section>
    </div>
  );
}
