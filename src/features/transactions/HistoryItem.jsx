import { WalletCards } from 'lucide-react';
import { formatCurrency, formatDate, fromPaisa } from '../../lib/finance';
import { CategoryIcon } from '../../components/ui';
import { translateSystemName, useI18n } from '../../i18n';

export function HistoryItem({
  entry,
  categoryMap,
  paymentMap,
  dateFormat,
  onOpen
}) {
  const { t, locale } = useI18n();
  const isBudgetChange = entry.historyType === 'budget';
  const categoryId = entry.categoryId || 'overall';
  const isBudgetAddition = entry.entryType === 'addition';
  const categoryName = translateSystemName(categoryId, categoryMap[categoryId]?.name || 'Category');
  const budgetLabel = categoryId === 'overall'
    ? t('Overall budget')
    : `${categoryName} ${t('Budget')}`;
  const budgetCategory = isBudgetAddition ? entry.budgetCategory || 'Other' : budgetLabel;
  const title = isBudgetChange
    ? isBudgetAddition
      ? budgetCategory
      : entry.amount === null
        ? `${budgetLabel} ${t('removed')}`
        : entry.previousAmount === null
          ? `${budgetLabel} ${t('set')}`
          : `${budgetLabel} ${t('updated')}`
    : entry.title;
  const descriptionPreview = isBudgetChange && entry.description
    ? entry.description.trim().replace(/\s+/g, ' ').split(' ').slice(0, 12).join(' ')
    : '';
  const durationLabel = isBudgetChange && isBudgetAddition
    ? (entry.periodType === 'custom_days' && entry.durationDays
        ? `${new Intl.NumberFormat(locale).format(entry.durationDays)} ${t('days')}`
        : entry.periodType === 'month'
          ? t('Full month')
          : null)
    : null;
  const subtitle = isBudgetChange
    ? descriptionPreview || 'Budget updated'
    : (() => {
        const paymentMethodLabel = translateSystemName(entry.paymentMethodId, paymentMap[entry.paymentMethodId]?.name || 'Cash');
        return entry.title ? `${paymentMethodLabel} · ${entry.title}` : paymentMethodLabel;
      })();
  const amount = isBudgetChange
    ? entry.amount === null
      ? t('Removed')
      : formatCurrency(fromPaisa(entry.amount))
    : formatCurrency(Number(entry.amount || 0));

  return (
    <button
      type="button"
      className="transaction-item transaction-row"
      onClick={() => onOpen(entry)}
      aria-label={t('View {name} transaction', { name: title })}
    >
      <div className={`transaction-icon ${isBudgetChange ? 'budget-change' : 'expense'}`}>
        {isBudgetChange ? (
          <WalletCards size={18} />
        ) : (
          <CategoryIcon nameOrId={categoryMap[entry.categoryId]?.name || entry.categoryId} size={18} />
        )}
      </div>
      <div className="transaction-copy">
        <strong>{isBudgetChange ? title : translateSystemName(entry.categoryId, categoryMap[entry.categoryId]?.name || t('Other'))}</strong>
        <span>
          {durationLabel ? <span className="budget-duration-badge">{durationLabel}</span> : null}
          {subtitle}
        </span>
      </div>
      <div className="transaction-meta align-right">
        <strong className={isBudgetChange ? 'budget-change-value' : 'expense'}>{amount}</strong>
        <span>{formatDate(entry.date, dateFormat)}</span>
      </div>
    </button>
  );
}
