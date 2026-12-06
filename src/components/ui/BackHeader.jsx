import { ArrowLeft } from 'lucide-react';
import { useI18n } from '../../i18n';

export function BackHeader({ title, onBack, backLabel = 'Back', iconSize = 22 }) {
  const { t } = useI18n();
  return (
    <header className="add-transaction-header">
      <button type="button" className="back-button" onClick={onBack} aria-label={t(backLabel)}>
        <ArrowLeft size={iconSize} />
      </button>
      <h1>{t(title)}</h1>
    </header>
  );
}
