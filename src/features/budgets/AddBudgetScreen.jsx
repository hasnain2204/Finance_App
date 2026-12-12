import { useMemo } from 'react';
import { BackHeader, StatusMessage, ThemedDatePicker, ThemedSelect } from '../../components/ui';
import { budgetCategories } from '../../hooks/useFinanceApp';
import { translateSystemName, useI18n } from '../../i18n';

const durationDaysOptions = Array.from({ length: 365 }, (_, index) => {
  const value = String(index + 1);
  return { value, label: value };
});

export function AddBudgetScreen({
  budgetFormRef,
  editingBudgetHistoryId,
  form,
  budgetTypes,
  status,
  dateFormat = 'DD MMM YYYY',
  onBack,
  onChange,
  onSave
}) {
  const { t } = useI18n();
  const options = useMemo(() => {
    if (Array.isArray(budgetTypes) && budgetTypes.length > 0) {
      return budgetTypes.map((type) => (
        typeof type === 'object' && type !== null
          ? translateSystemName(type.id, type.name)
          : t(String(type))
      ));
    }
    return budgetCategories;
  }, [budgetTypes, t]);

  return (
    <main className="add-transaction-shell add-budget-shell">
      <BackHeader
        title={editingBudgetHistoryId ? 'Edit Budget' : 'Add Budget'}
        onBack={onBack}
        backLabel="Back to budgets"
        iconSize={20}
      />

      <section className="add-transaction-content">
        <form ref={budgetFormRef} className="budget-form transaction-form" onSubmit={onSave} noValidate>
          <div className="form-inline-row">
            <label htmlFor="budget-amount" className="form-inline-label">
              {t('Amount')} <span className="required-star" aria-hidden="true">*</span>
            </label>
            <div className="form-inline-control">
              <input
                id="budget-amount"
                name="amount"
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                placeholder="0.00"
                value={form.amount}
                onChange={onChange}
                required
              />
            </div>
          </div>

          <div className="form-inline-row">
            <label htmlFor="budget-category" className="form-inline-label">{t('Category')}</label>
            <div className="form-inline-control">
              <ThemedSelect
                id="budget-category"
                name="budgetCategory"
                label={t('Budget Category')}
                value={form.budgetCategory}
                onChange={onChange}
                required
                options={options}
              />
            </div>
          </div>

          <div className="form-inline-row">
            <label htmlFor="budget-date" className="form-inline-label">{t('Date')}</label>
            <div className="form-inline-control">
              <ThemedDatePicker
                id="budget-date"
                name="date"
                label={t('Date')}
                value={form.date}
                onChange={onChange}
                dateFormat={dateFormat}
                required
              />
            </div>
          </div>

          <div className="form-inline-row budget-duration-row">
            <label className="form-inline-label">{t('Duration')}</label>
            <div className="form-inline-control">
              <div className="budget-duration-toggle-group" role="radiogroup" aria-label={t('Budget Duration')}>
                <label className={`budget-duration-option ${form.periodType !== 'custom_days' ? 'active' : ''}`}>
                  <input
                    type="radio"
                    name="budget-duration"
                    value="month"
                    checked={form.periodType !== 'custom_days'}
                    aria-label={t('Month')}
                    onChange={() => onChange({ target: { name: 'periodType', value: 'month' } })}
                  />
                  <span aria-hidden="true">M</span>
                </label>
                <div className={`budget-duration-option budget-duration-days ${form.periodType === 'custom_days' ? 'active' : ''}`}>
                  <label className="budget-duration-radio">
                    <input
                      type="radio"
                      name="budget-duration"
                      value="custom_days"
                      checked={form.periodType === 'custom_days'}
                      aria-label={t('Days')}
                      onChange={() => {
                        onChange({ target: { name: 'periodType', value: 'custom_days' } });
                        if (!form.durationDays) {
                          onChange({ target: { name: 'durationDays', value: '30' } });
                        }
                      }}
                    />
                    <span>{t('Days')}</span>
                  </label>
                  <ThemedSelect
                    id="budget-duration-days"
                    name="durationDays"
                    label={t('Budget duration in days')}
                    value={form.durationDays || '30'}
                    onChange={onChange}
                    disabled={form.periodType !== 'custom_days'}
                    required={form.periodType === 'custom_days'}
                    options={durationDaysOptions}
                    className="budget-duration-days-picker"
                    placeholder="Select days"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="form-inline-row">
            <label htmlFor="budget-description" className="form-inline-label">{t('Description')}</label>
            <div className="form-inline-control">
              <input
                id="budget-description"
                name="description"
                value={form.description}
                onChange={onChange}
                placeholder={t('Description')}
              />
            </div>
          </div>

          <button className="primary-action full transaction-save-button" type="submit">
            {editingBudgetHistoryId ? t('Save Changes') : t('Save Budget')}
          </button>

          <StatusMessage type={status.type} message={status.message} />
        </form>
      </section>
    </main>
  );
}
