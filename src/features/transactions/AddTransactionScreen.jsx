import { BackHeader, StatusMessage, ThemedDatePicker, ThemedSelect } from '../../components/ui';
import { translateSystemName, useI18n } from '../../i18n';

export function AddTransactionScreen({
  editingTransactionId,
  form,
  categories,
  paymentMethods,
  status,
  dateFormat = 'DD MMM YYYY',
  onBack,
  onChange,
  onSubmit
}) {
  const { t } = useI18n();
  return (
    <main className="add-transaction-shell">
      <BackHeader
        title={editingTransactionId ? 'Edit Expense' : 'Add Expense'}
        onBack={onBack}
        backLabel={editingTransactionId ? 'Back to transactions' : 'Back to home'}
        iconSize={20}
      />

      <section className="add-transaction-content">
        <form className="transaction-form" onSubmit={onSubmit} noValidate>
          <div className="form-inline-row">
            <label htmlFor="transaction-amount" className="form-inline-label">
              {t('Amount')} <span className="required-star" aria-hidden="true">*</span>
            </label>
            <div className="form-inline-control">
              <input
                id="transaction-amount"
                name="amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={form.amount}
                onChange={onChange}
                placeholder="0.00"
              />
            </div>
          </div>

          <div className="form-inline-row">
            <label htmlFor="transaction-category" className="form-inline-label">{t('Category')}</label>
            <div className="form-inline-control">
              <ThemedSelect
                id="transaction-category"
                name="categoryId"
                label={t('Category')}
                value={form.categoryId}
                onChange={onChange}
                options={categories.map((c) => ({ value: c.id, label: translateSystemName(c.id, c.name) }))}
              />
            </div>
          </div>

          <div className="form-inline-row">
            <label htmlFor="transaction-method" className="form-inline-label">{t('Payment Method')}</label>
            <div className="form-inline-control">
              <ThemedSelect
                id="transaction-method"
                name="paymentMethodId"
                label={t('Payment Method')}
                value={form.paymentMethodId}
                onChange={onChange}
                options={paymentMethods.map((m) => ({ value: m.id, label: translateSystemName(m.id, m.name) }))}
              />
            </div>
          </div>

          <div className="form-inline-row">
            <label htmlFor="transaction-date" className="form-inline-label">{t('Date')}</label>
            <div className="form-inline-control">
              <ThemedDatePicker
                id="transaction-date"
                name="date"
                label={t('Date')}
                value={form.date}
                onChange={onChange}
                dateFormat={dateFormat}
              />
            </div>
          </div>

          <div className="form-inline-row">
            <label htmlFor="transaction-title" className="form-inline-label">{t('Description')}</label>
            <div className="form-inline-control">
              <input id="transaction-title" name="title" value={form.title} onChange={onChange} placeholder={t('Description')} />
            </div>
          </div>

          <button className="primary-action full transaction-save-button" type="submit">
            {editingTransactionId ? t('Save Changes') : t('Save Expense')}
          </button>
        </form>

        <StatusMessage type={status.type} message={status.message} />

        {/* <p className="transaction-device-note">Saved on this device.</p> */}
      </section>
    </main>
  );
}
