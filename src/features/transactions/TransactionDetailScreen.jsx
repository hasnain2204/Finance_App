import { Trash2, WalletCards } from 'lucide-react';
import { formatCurrency, formatDate, fromPaisa } from '../../lib/finance';
import { BackHeader, ConfirmDialog, CategoryIcon } from '../../components/ui';
import { translateSystemName, useI18n } from '../../i18n';

export function TransactionDetailScreen({
  selectedTransaction,
  categoryMap,
  paymentMap,
  preferences,
  showDeleteConfirm,
  onBack,
  onEditBudget,
  onEditTransaction,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete
}) {
  const { t, locale } = useI18n();
  if (!selectedTransaction) return null;

  if (selectedTransaction.historyType === 'budget') {
    const date = new Date(`${selectedTransaction.date}T00:00:00`);
    const time = selectedTransaction.createdAt
      ? new Date(selectedTransaction.createdAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
      : '—';
    const isBudgetAddition = selectedTransaction.entryType === 'addition';
    const budgetLabel = !selectedTransaction.categoryId || selectedTransaction.categoryId === 'overall'
      ? t('Overall budget')
      : `${translateSystemName(selectedTransaction.categoryId, categoryMap[selectedTransaction.categoryId]?.name || 'Category')} ${t('Budget')}`;

    return (
      <main className="detail-shell">
        <BackHeader
          title={t('Budget Entry')}
          onBack={onBack}
          backLabel={t('Back to budget history')}
        />

        <section className="detail-content">
          <section className="transaction-detail-layout">
            <div className="detail-summary">
              <span className="detail-icon budget-change"><WalletCards size={26} strokeWidth={1.7} /></span>
              <h2>{budgetLabel}</h2>
              <strong className="budget-change-value">
                {!isBudgetAddition && selectedTransaction.amount === null
                  ? t('Removed')
                  : formatCurrency(fromPaisa(selectedTransaction.amount))}
              </strong>
              <p>
                {isBudgetAddition
                  ? t('Added to your overall budget')
                  : selectedTransaction.amount === null
                    ? t('Budget limit removed')
                    : selectedTransaction.previousAmount === null
                      ? t('Budget limit set')
                      : t('Budget limit updated')}
              </p>
            </div>

            <div className="detail-card">
              <div><span>{t('Date')}</span><strong>{formatDate(date, preferences?.dateFormat)}</strong></div>
              <div><span>{t('Time')}</span><strong>{time}</strong></div>
              {isBudgetAddition ? (
                <>
                  <div>
                    <span>{t('Duration')}</span>
                    <strong>
                      {selectedTransaction.periodType === 'custom_days' && selectedTransaction.durationDays
                        ? `${new Intl.NumberFormat(locale).format(selectedTransaction.durationDays)} ${t('days')}`
                        : t('Full month')}
                    </strong>
                  </div>
                  <div>
                    <span>{t('Balance before')}</span>
                    <strong>{formatCurrency(fromPaisa(selectedTransaction.previousAmount || 0))}</strong>
                  </div>
                  <div>
                    <span>{t('Amount added')}</span>
                    <strong>{formatCurrency(fromPaisa(selectedTransaction.amount))}</strong>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <span>{t('Previous limit')}</span>
                    <strong>{selectedTransaction.previousAmount === null ? t('Not set') : formatCurrency(fromPaisa(selectedTransaction.previousAmount))}</strong>
                  </div>
                  <div>
                    <span>{t('New limit')}</span>
                    <strong>{selectedTransaction.amount === null ? t('Not set') : formatCurrency(fromPaisa(selectedTransaction.amount))}</strong>
                  </div>
                </>
              )}
              {selectedTransaction.description ? (
                <div><span>{t('Description')}</span><strong>{selectedTransaction.description}</strong></div>
              ) : null}
            </div>

            <div className="detail-actions">
              {selectedTransaction.amount !== null ? (
                <button
                  type="button"
                  className="detail-edit-button"
                  onClick={() => onEditBudget(selectedTransaction)}
                >
                  {t('Edit')}
                </button>
              ) : null}
              <button
                type="button"
                className="detail-delete-button"
                onClick={onRequestDelete}
              >
                <Trash2 size={17} /> {t('Delete')}
              </button>
            </div>
          </section>
        </section>

        <ConfirmDialog
          open={showDeleteConfirm}
          titleId="delete-budget-title"
          title={t('Delete Budget History?')}
          description={isBudgetAddition
            ? t('This budget addition will be removed from your total balance.')
            : t('This change will be removed and the previous budget value restored.')}
          onCancel={onCancelDelete}
          onConfirm={onConfirmDelete}
        />
      </main>
    );
  }

  const categoryName = translateSystemName(selectedTransaction.categoryId, categoryMap[selectedTransaction.categoryId]?.name || 'Other');
  const methodName = translateSystemName(selectedTransaction.paymentMethodId, paymentMap[selectedTransaction.paymentMethodId]?.name || 'Other');
  const date = new Date(`${selectedTransaction.date}T00:00:00`);

  return (
    <main className="detail-shell">
      <BackHeader
        title={t('Transaction Detail')}
        onBack={onBack}
        backLabel={t('Back to transactions')}
      />

      <section className="detail-content">
        <section className="transaction-detail-layout">
          <div className="detail-summary">
            <span className="detail-icon expense"><CategoryIcon nameOrId={categoryMap[selectedTransaction.categoryId]?.name || selectedTransaction.categoryId} size={26} /></span>
            <h2>{categoryName}</h2>
            <strong className="expense">- {formatCurrency(Number(selectedTransaction.amount || 0))}</strong>
            <p>{t('Expense')}</p>
          </div>

          <div className="detail-card">
            <div><span>{t('Date')}</span><strong>{formatDate(date, preferences?.dateFormat)}</strong></div>
            <div><span>{t('Time')}</span><strong>{selectedTransaction.createdAt ? new Date(selectedTransaction.createdAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) : '02:30 PM'}</strong></div>
            <div><span>{t('Payment Method')}</span><strong>{methodName}</strong></div>
            <div><span>{t('Description')}</span><strong>{selectedTransaction.title || t('No description')}</strong></div>
          </div>

          <div className="detail-actions">
            <button type="button" className="detail-edit-button" onClick={onEditTransaction}>{t('Edit')}</button>
            <button type="button" className="detail-delete-button" onClick={onRequestDelete}><Trash2 size={17} /> {t('Delete')}</button>
          </div>
        </section>
      </section>

      <ConfirmDialog
        open={showDeleteConfirm}
        titleId="delete-title"
        title={t('Delete Transaction?')}
        description={t('This transaction will be permanently removed.')}
        onCancel={onCancelDelete}
        onConfirm={onConfirmDelete}
      />
    </main>
  );
}
